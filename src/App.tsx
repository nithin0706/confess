import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Coffee, 
  Send, 
  Home as HomeIcon, 
  MessageSquare, 
  Sparkles, 
  Leaf, 
  Zap,
  ArrowRight,
  Clock
} from 'lucide-react';

// --- Constants ---
const ALLOWED_REACTIONS = ['😂', '❤️', '🔥', '😢'];

// --- Types ---
interface Reaction {
  type: string;
  count: number;
  user_reacted: number;
}

interface Confession {
  id: string | number;
  content: string;
  user_id: string;
  username: string | null;
  created_at: string;
  reactions: Reaction[];
}

type View = 'home' | 'feed';

// --- Components ---

const ReactionButton: React.FC<{ 
  emoji: string, 
  count: number, 
  active: boolean, 
  onClick: () => void | Promise<void>
}> = ({ 
  emoji, 
  count, 
  active, 
  onClick 
}) => (
  <button 
    onClick={(e) => {
      e.stopPropagation();
      onClick();
    }}
    className={`flex items-center gap-1.5 px-3 py-1 rounded-full border-2 transition-all ${
      active 
        ? 'bg-primary border-black text-black scale-105' 
        : 'bg-white border-slate-200 text-slate-500 hover:border-black hover:text-black'
    }`}
  >
    <span className="text-sm">{emoji}</span>
    <span className="text-xs font-archivo">{count}</span>
  </button>
);

const FloatingIcons = () => (
  <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
    <div className="floating-icon top-20 left-4 rotate-12">
      <Coffee size={64} />
    </div>
    <div className="floating-icon top-40 right-6 -rotate-12">
      <Sparkles size={48} />
    </div>
    <div className="floating-icon bottom-40 left-10 rotate-45">
      <Zap size={40} />
    </div>
    <div className="floating-icon top-1/2 right-1/4 rotate-[30deg]">
      <Sparkles size={32} />
    </div>
    <div className="floating-icon bottom-1/4 right-8 -rotate-12">
      <Leaf size={72} />
    </div>
  </div>
);

const Header = () => (
  <header className="flex items-center justify-between p-6 relative z-10">
    <div className="p-2 bg-white border-2 border-black rounded-lg neo-brutalism">
      <Coffee className="block" />
    </div>
  </header>
);

const Navigation = ({ currentView, setView }: { currentView: View, setView: (v: View) => void }) => (
  <nav className="sticky bottom-0 w-full border-t-4 border-black bg-white px-6 py-4 z-30">
    <div className="flex justify-around items-center max-w-md mx-auto">
      <button 
        onClick={() => setView('home')}
        className={`flex flex-col items-center gap-1 transition-colors ${currentView === 'home' ? 'text-primary' : 'text-slate-400'}`}
      >
        <HomeIcon size={32} strokeWidth={currentView === 'home' ? 3 : 2} />
        <span className="text-[10px] font-archivo uppercase">Home</span>
      </button>
      <button 
        onClick={() => setView('feed')}
        className={`flex flex-col items-center gap-1 transition-colors ${currentView === 'feed' ? 'text-primary' : 'text-slate-400'}`}
      >
        <MessageSquare size={32} strokeWidth={currentView === 'feed' ? 3 : 2} />
        <span className="text-[10px] font-archivo uppercase">Feed</span>
      </button>
    </div>
  </nav>
);

export default function App() {
  const [view, setView] = useState<View>('home');
  const [confession, setConfession] = useState('');
  const [confessions, setConfessions] = useState<Confession[]>([]);
  const [userId, setUserId] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [myReactions, setMyReactions] = useState<Record<string, string>>({});

  // Initialize User ID and local reactions
  useEffect(() => {
    let id = localStorage.getItem('spill_the_beans_user_id');
    if (!id) {
      id = Math.random().toString(36).substring(2, 15);
      localStorage.setItem('spill_the_beans_user_id', id);
    }
    setUserId(id);

    const savedReactions = localStorage.getItem('spill_the_beans_reactions');
    let initialReactions = {};
    if (savedReactions) {
      try {
        initialReactions = JSON.parse(savedReactions);
        // Migration: if it was an array (old format), just take the last one
        Object.keys(initialReactions).forEach(key => {
          if (Array.isArray((initialReactions as any)[key])) {
            (initialReactions as any)[key] = (initialReactions as any)[key].pop() || null;
          }
        });
        setMyReactions(initialReactions);
      } catch (e) {
        console.error('Failed to parse saved reactions');
      }
    }

    if (view === 'feed') fetchConfessions(id, initialReactions);
  }, []);

  // Fetch Confessions
  const fetchConfessions = async (uid?: string, reactionsOverride?: Record<string, string>) => {
    try {
      const effectiveId = uid || userId;
      if (!effectiveId) return;
      
      const url = `/api/confessions?userId=${effectiveId}`;
      const res = await fetch(url);
      const data = await res.json();
      
      const activeReactions = reactionsOverride || myReactions;
      
      // Merge local reaction state into the fetched data
      const enrichedData = data.map((c: Confession) => ({
        ...c,
        reactions: c.reactions.map(r => ({
          ...r,
          user_reacted: activeReactions[String(c.id)] === r.type ? 1 : 0
        }))
      }));
      
      setConfessions(enrichedData);
    } catch (err) {
      console.error('Failed to fetch:', err);
    }
  };

  const handleReaction = async (confessionId: string | number, type: string) => {
    const idStr = String(confessionId);
    const currentReaction = myReactions[idStr];
    
    try {
      // 1. If clicking the SAME reaction -> UNDO (Remove)
      if (currentReaction === type) {
        const res = await fetch('/api/reactions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ confessionId, userId, type, action: 'remove' }),
        });
        
        if (res.ok) {
          const updatedReactions = { ...myReactions };
          delete updatedReactions[idStr];
          setMyReactions(updatedReactions);
          localStorage.setItem('spill_the_beans_reactions', JSON.stringify(updatedReactions));
          fetchConfessions(userId, updatedReactions);
        }
        return;
      }

      // 2. If clicking a DIFFERENT reaction while one exists -> SWAP
      if (currentReaction) {
        // Remove old one first
        await fetch('/api/reactions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ confessionId, userId, type: currentReaction, action: 'remove' }),
        });
      }

      // 3. Add the NEW reaction
      const res = await fetch('/api/reactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confessionId, userId, type, action: 'add' }),
      });
      
      if (res.ok) {
        const updatedReactions = {
          ...myReactions,
          [idStr]: type
        };
        setMyReactions(updatedReactions);
        localStorage.setItem('spill_the_beans_reactions', JSON.stringify(updatedReactions));
        fetchConfessions(userId, updatedReactions);
      }
    } catch (err) {
      console.error('Failed to react:', err);
    }
  };

  useEffect(() => {
    if (view === 'feed') fetchConfessions();
  }, [view, userId]);

  const handleSend = async () => {
    if (!confession.trim() || isSending) return;
    
    let currentUserId = userId;
    if (!currentUserId) {
      currentUserId = localStorage.getItem('spill_the_beans_user_id') || Math.random().toString(36).substring(2, 15);
      localStorage.setItem('spill_the_beans_user_id', currentUserId);
      setUserId(currentUserId);
    }

    console.log('Sending confession...', { userId: currentUserId });
    setIsSending(true);
    try {
      const res = await fetch('/api/confessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          content: confession, 
          userId: currentUserId,
          username: null
        }),
      });
      if (res.ok) {
        console.log('Confession sent successfully');
        setConfession('');
        await fetchConfessions(currentUserId); // Fetch immediately with current ID
        setView('feed');
      } else {
        const error = await res.json();
        console.error('Failed to send confession:', error);
      }
    } catch (err) {
      console.error('Failed to send:', err);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="flex flex-col min-h-screen relative overflow-x-hidden">
      <FloatingIcons />
      <Header />

      <main className="flex-1 flex flex-col px-6 pt-4 pb-12 max-w-md mx-auto w-full relative z-10">
        <AnimatePresence mode="wait">
          {view === 'home' && (
            <motion.div 
              key="home"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="flex-1 flex flex-col"
            >
              <div className="mb-10 text-center">
                <h1 className="text-[2.75rem] leading-tight font-chunky text-black uppercase tracking-tight mb-3 drop-shadow-[4px_4px_0px_#0df20d]">
                  Spill the<br />Beans!
                </h1>
                <p className="text-base font-bold bg-white inline-block px-3 py-1 border-2 border-black -rotate-1 neo-brutalism">
                  The tea is hot, don't waste it.
                </p>
              </div>

              <div className="flex-1 flex flex-col gap-6">
                <div className="relative">
                  <div className="absolute -top-4 -left-2 bg-black text-white text-xs font-archivo px-3 py-1 uppercase tracking-tighter rotate-[-2deg] z-20">
                    Top Secret
                  </div>
                  <textarea 
                    value={confession}
                    onChange={(e) => setConfession(e.target.value)}
                    className="w-full min-h-[280px] p-6 text-xl font-medium bg-white border-4 border-black rounded-xl neo-brutalism focus:ring-0 focus:outline-none placeholder-slate-400 text-slate-900 relative z-10" 
                    placeholder="What's the tea?"
                  />
                  <div className="absolute -bottom-4 -right-2 bg-primary border-4 border-black p-3 rounded-full z-20 neo-brutalism">
                    <MessageSquare className="text-black font-bold" size={24} />
                  </div>
                </div>

                <button 
                  onClick={handleSend}
                  disabled={isSending}
                  className="w-full bg-primary text-black font-archivo uppercase text-2xl py-6 rounded-2xl border-4 border-black neo-brutalism-button flex items-center justify-center gap-3 disabled:opacity-50"
                >
                  {isSending ? 'Sending...' : 'Send It!'}
                  {!isSending && <Send className="font-black" size={32} />}
                </button>

                <div className="text-center mt-6 rotate-[-3deg]">
                  <button 
                    onClick={() => setView('feed')}
                    className="inline-block bg-white border-2 border-black px-6 py-2 font-archivo uppercase text-sm neo-brutalism hover:bg-primary transition-colors"
                  >
                    View All Confessions →
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {view === 'feed' && (
            <motion.div 
              key="feed"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="flex-1 flex flex-col"
            >
              <div className="mb-10 flex items-center justify-center relative">
                <button 
                  onClick={(e) => {
                    e.preventDefault();
                    setView('home');
                  }}
                  className="absolute left-0 bg-white border-4 border-black p-3 rounded-xl neo-brutalism-button hover:bg-primary transition-all z-[100] cursor-pointer flex items-center justify-center"
                  aria-label="Back to home"
                >
                  <ArrowRight className="rotate-180 text-black" size={24} strokeWidth={3} />
                </button>
                <h2 className="text-4xl font-chunky text-black uppercase tracking-tight text-center drop-shadow-[3px_3px_0px_#0df20d] px-16">
                  The Feed
                </h2>
              </div>

              <div className="flex flex-col gap-6 pb-8">
                {confessions.length === 0 ? (
                  <div className="bg-white border-4 border-black p-8 rounded-xl neo-brutalism text-center">
                    <p className="font-archivo uppercase text-slate-400">No tea spilled yet...</p>
                  </div>
                ) : (
                  confessions.map((c, i) => (
                    <motion.div 
                      key={c.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.05 }}
                      className="bg-white border-4 border-black p-6 rounded-xl neo-brutalism relative group"
                    >
                      <div className="absolute -top-3 -left-2 bg-black text-white text-[10px] font-archivo px-2 py-0.5 uppercase tracking-tighter rotate-[-1deg]">
                        {new Date(c.created_at).toLocaleDateString()}
                      </div>
                      
                      <div className="mb-2 flex items-center gap-2">
                        <span className="text-[10px] font-archivo uppercase text-slate-400">
                          {c.username ? `@${c.username}` : 'Anonymous'}
                        </span>
                      </div>

                      <p className="text-lg font-medium text-slate-800 leading-relaxed">
                        {c.content}
                      </p>
                      <div className="mt-4 flex items-center gap-2 text-slate-400">
                        <Clock size={14} />
                        <span className="text-[10px] font-archivo uppercase">
                          {new Date(c.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                        {c.user_id === userId && (
                          <span className="ml-auto bg-primary/20 text-primary-dark text-[10px] font-archivo px-2 py-0.5 rounded border border-primary/30 uppercase">
                            Your Tea
                          </span>
                        )}
                      </div>

                      <div className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap gap-2 relative">
                        {ALLOWED_REACTIONS.map((emoji) => {
                          const reaction = c.reactions.find(r => r.type === emoji);
                          return (
                            <ReactionButton 
                              key={emoji}
                              emoji={emoji} 
                              count={reaction?.count || 0} 
                              active={!!reaction?.user_reacted} 
                              onClick={() => handleReaction(c.id, emoji)} 
                            />
                          );
                        })}
                      </div>
                    </motion.div>
                  ))
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <Navigation currentView={view} setView={setView} />
    </div>
  );
}
