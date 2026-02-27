import express from "express";
import { createServer as createViteServer } from "vite";
import { createClient } from "@supabase/supabase-js";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Supabase configuration
const supabaseUrl = process.env.SUPABASE_URL || '';
const supabaseKey = process.env.SUPABASE_ANON_KEY || '';
const supabase = createClient(supabaseUrl, supabaseKey);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Routes
  app.get("/api/confessions", async (req, res) => {
    try {
      const { userId } = req.query;
      console.log(`Fetching confessions from Supabase for user: ${userId}`);
      
      const { data, error } = await supabase
        .from('confess')
        .select('*')
        .order('id', { ascending: false }); // Use id for sorting if created_at is missing

      if (error) {
        console.error('Supabase Fetch Error Details:', JSON.stringify(error, null, 2));
        throw error;
      }

      // Map Supabase 'confess' table to app's expected format
      const mappedData = data.map(item => ({
        id: item.id,
        content: item.confession,
        user_id: item.user_id || 'anonymous',
        username: item.username || null,
        created_at: item.created_at || new Date().toISOString(),
        reactions: [
          { type: '😂', count: item.laugh || 0, user_reacted: 0 },
          { type: '❤️', count: item.like || 0, user_reacted: 0 },
          { type: '🔥', count: item.fire || 0, user_reacted: 0 },
          { type: '😢', count: item.smile || 0, user_reacted: 0 },
        ]
      }));

      res.json(mappedData);
    } catch (error: any) {
      console.error('Supabase fetch error:', error.message || error);
      res.status(500).json({ error: error.message || "Failed to fetch confessions" });
    }
  });

  app.post("/api/reactions", async (req, res) => {
    try {
      const { confessionId, type, action } = req.body; // action can be 'add' or 'remove'
      if (!confessionId || !type) {
        return res.status(400).json({ error: "Missing required fields" });
      }

      const isRemoving = action === 'remove';

      // Map emoji to column name
      const emojiToColumn: Record<string, string> = {
        '😂': 'laugh',
        '❤️': 'like',
        '🔥': 'fire',
        '😢': 'smile'
      };

      const columnName = emojiToColumn[type];
      if (!columnName) return res.status(400).json({ error: "Invalid reaction type" });

      const { data: current, error: fetchError } = await supabase
        .from('confess')
        .select(columnName)
        .eq('id', confessionId)
        .single();

      if (fetchError) throw fetchError;

      let newCount = (current[columnName] || 0);
      if (isRemoving) {
        newCount = Math.max(0, newCount - 1);
      } else {
        newCount = newCount + 1;
      }

      const { error: updateError } = await supabase
        .from('confess')
        .update({ [columnName]: newCount })
        .eq('id', confessionId);

      if (updateError) throw updateError;

      res.json({ status: isRemoving ? "removed" : "added" });
    } catch (error) {
      console.error('Supabase reaction error:', error);
      res.status(500).json({ error: "Failed to process reaction" });
    }
  });

  app.post("/api/confessions", async (req, res) => {
    try {
      const { content, userId, username } = req.body;
      console.log(`Received new confession for Supabase from ${userId}`);
      
      if (!content || !userId) {
        return res.status(400).json({ error: "Content and userId are required" });
      }

      // We only insert columns that the user mentioned are in their table
      // Plus we try to include user_id/username if they exist
      const insertData: any = { 
        confession: content, 
        like: 0,
        fire: 0,
        laugh: 0,
        smile: 0
      };

      // Only add these if we are sure they won't break the insert 
      // or if we want to test if they exist.
      // Given the user's error, they likely don't have these columns.
      // insertData.user_id = userId; 
      // insertData.username = username || null;

      const { data, error } = await supabase
        .from('confess')
        .insert([insertData])
        .select();

      if (error) {
        console.error('Supabase Error Details:', JSON.stringify(error, null, 2));
        throw error;
      }

      if (!data || data.length === 0) {
        throw new Error("No data returned from insert");
      }

      console.log(`Confession saved to Supabase with ID: ${data[0].id}`);
      res.json({ id: data[0].id, content, userId, username });
    } catch (error: any) {
      console.error('Supabase save error:', error.message || error);
      res.status(500).json({ error: error.message || "Failed to save confession" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
