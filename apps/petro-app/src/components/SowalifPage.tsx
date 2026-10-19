import { useState, useEffect, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Send, User, MessageCircle, Sparkles } from 'lucide-react';
import { toast } from 'sonner';

interface ChatMessage {
  id: string;
  sender_name: string;
  message: string;
  created_at: string;
}

interface FloatingMessage extends ChatMessage {
  animationId: number;
}

const EMOJIS = ['💬', '✨', '🎉', '💫', '🌟', '😊', '👋', '❤️'];
const MAX_VISIBLE_MESSAGES = 8;
const MESSAGE_DISPLAY_TIME = 8000; // 8 seconds per message
const STORAGE_KEY_NAME = 'petroshift-user-name';

export function SowalifPage() {
  const [allMessages, setAllMessages] = useState<ChatMessage[]>([]);
  const [visibleMessages, setVisibleMessages] = useState<FloatingMessage[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [senderName, setSenderName] = useState(() => {
    // Load saved name from localStorage on init
    if (typeof window !== 'undefined') {
      return localStorage.getItem(STORAGE_KEY_NAME) || '';
    }
    return '';
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [bannedWords, setBannedWords] = useState<string[]>([]);
  const [floatingEmojis, setFloatingEmojis] = useState<{ id: number; emoji: string; x: number }[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);
  const messageIndexRef = useRef(0);
  const animationIdCounter = useRef(0);

  // Save name to localStorage when it changes
  useEffect(() => {
    if (senderName.trim()) {
      localStorage.setItem(STORAGE_KEY_NAME, senderName.trim());
    }
  }, [senderName]);

  const addFloatingEmoji = () => {
    const emoji = EMOJIS[Math.floor(Math.random() * EMOJIS.length)];
    const id = Date.now();
    const x = Math.random() * 80 + 10;
    setFloatingEmojis(prev => [...prev, { id, emoji, x }]);
    setTimeout(() => {
      setFloatingEmojis(prev => prev.filter(e => e.id !== id));
    }, 3000);
  };

  // Add a new message to the visible floating messages
  const addMessageToView = (message: ChatMessage) => {
    const animationId = animationIdCounter.current++;
    const floatingMsg: FloatingMessage = { ...message, animationId };
    
    setVisibleMessages(prev => {
      const updated = [...prev, floatingMsg];
      // Keep only the last MAX_VISIBLE_MESSAGES
      if (updated.length > MAX_VISIBLE_MESSAGES) {
        return updated.slice(-MAX_VISIBLE_MESSAGES);
      }
      return updated;
    });

    // Remove message after animation completes
    setTimeout(() => {
      setVisibleMessages(prev => prev.filter(m => m.animationId !== animationId));
    }, MESSAGE_DISPLAY_TIME);
  };

  // Cycle through messages continuously
  useEffect(() => {
    if (allMessages.length === 0 || isLoading) return;

    const showNextMessage = () => {
      const msg = allMessages[messageIndexRef.current % allMessages.length];
      addMessageToView(msg);
      addFloatingEmoji();
      messageIndexRef.current++;
    };

    // Show first message immediately
    showNextMessage();

    // Then show new message every 2 seconds
    const interval = setInterval(showNextMessage, 2000);

    return () => clearInterval(interval);
  }, [allMessages, isLoading]);

  useEffect(() => {
    const loadData = async () => {
      setIsLoading(true);
      
      const { data: bannedData } = await supabase
        .from('banned_words')
        .select('word');
      
      if (bannedData) {
        setBannedWords(bannedData.map(w => w.word.toLowerCase()));
      }
      
      await supabase
        .from('chat_messages')
        .delete()
        .lt('created_at', new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString());
      
      const { data, error } = await supabase
        .from('chat_messages')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) {
        console.error('Error loading messages:', error);
        toast.error('فشل تحميل الرسائل');
      } else {
        setAllMessages((data || []).reverse());
      }
      setIsLoading(false);
    };

    loadData();

    const channel = supabase
      .channel('chat-messages')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'chat_messages'
        },
        (payload) => {
          const newMsg = payload.new as ChatMessage;
          setAllMessages(prev => [...prev, newMsg]);
          // Immediately show new message
          addMessageToView(newMsg);
          addFloatingEmoji();
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'chat_messages'
        },
        (payload) => {
          const deletedId = payload.old.id;
          setAllMessages(prev => prev.filter(msg => msg.id !== deletedId));
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const containsBannedWord = (text: string): boolean => {
    const lowerText = text.toLowerCase();
    return bannedWords.some(word => lowerText.includes(word));
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!newMessage.trim()) return;

    if (containsBannedWord(newMessage)) {
      toast.error('الرسالة تحتوي على كلمات محظورة');
      return;
    }
    
    setIsSending(true);
    
    const { error } = await supabase
      .from('chat_messages')
      .insert({
        message: newMessage.trim(),
        sender_name: senderName.trim() || 'مجهول'
      });

    if (error) {
      console.error('Error sending message:', error);
      toast.error('فشل إرسال الرسالة');
    } else {
      setNewMessage('');
    }
    
    setIsSending(false);
  };

  return (
    <div className="flex flex-col h-full pb-20 bg-gradient-to-b from-background via-background to-secondary/30 relative overflow-hidden" ref={containerRef}>
      {/* Floating emojis */}
      {floatingEmojis.map(({ id, emoji, x }) => (
        <div
          key={id}
          className="floating-emoji absolute text-3xl pointer-events-none z-50"
          style={{ left: `${x}%`, bottom: '140px' }}
        >
          {emoji}
        </div>
      ))}

      {/* Header */}
      <div className="bg-gradient-to-r from-primary/10 via-accent/10 to-primary/10 backdrop-blur-sm border-b border-border/50 p-4 relative z-10">
        <div className="absolute inset-0 bg-gradient-to-r from-primary/5 to-accent/5 animate-pulse-soft" />
        <div className="relative flex items-center justify-center gap-2">
          <MessageCircle className="w-6 h-6 text-primary animate-bounce-soft" />
          <h1 className="text-2xl font-bold bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">
            سوالف
          </h1>
          <Sparkles className="w-5 h-5 text-accent animate-pulse" />
        </div>
        <p className="text-xs text-muted-foreground text-center mt-1 flex items-center justify-center gap-1">
          <span className="inline-block w-2 h-2 bg-green-500 rounded-full animate-pulse" />
          الرسائل تختفي بعد يومين ✨
        </p>
      </div>

      {/* Name input */}
      <div className="bg-card/60 backdrop-blur-sm border-b border-border/30 p-3 relative z-10">
        <div className="flex items-center gap-3 max-w-lg mx-auto">
          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-primary to-accent flex items-center justify-center shadow-lg">
            <User className="w-4 h-4 text-primary-foreground" />
          </div>
          <Input
            type="text"
            placeholder="اسمك (اختياري) ✍️"
            value={senderName}
            onChange={(e) => setSenderName(e.target.value)}
            className="text-sm h-10 bg-background/50 border-border/50 rounded-full px-4 focus:ring-2 focus:ring-primary/30 transition-all"
            maxLength={20}
          />
        </div>
      </div>

      {/* TikTok-style floating messages area */}
      <div className="flex-1 relative overflow-hidden">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center h-full gap-3">
            <div className="relative">
              <div className="w-12 h-12 rounded-full border-4 border-primary/30 border-t-primary animate-spin" />
              <Sparkles className="w-5 h-5 text-accent absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
            </div>
            <p className="text-muted-foreground text-sm">جاري التحميل...</p>
          </div>
        ) : allMessages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-muted-foreground gap-4">
            <div className="w-20 h-20 rounded-full bg-gradient-to-br from-primary/20 to-accent/20 flex items-center justify-center animate-pulse-glow">
              <MessageCircle className="w-10 h-10 text-primary" />
            </div>
            <div className="text-center">
              <p className="text-lg font-medium">لا توجد رسائل بعد</p>
              <p className="text-sm mt-1">كن أول من يبدأ السوالف! 🎉</p>
            </div>
          </div>
        ) : (
          <div className="absolute inset-0 flex flex-col justify-end p-4 pb-2 pointer-events-none">
            {visibleMessages.map((msg, index) => (
              <div 
                key={`${msg.id}-${msg.animationId}`}
                className="tiktok-message-float mb-2 pointer-events-auto max-w-[85%]"
                style={{ 
                  animationDelay: `${index * 0.1}s`,
                }}
              >
                <div className="inline-flex items-start gap-2 bg-card/90 backdrop-blur-md rounded-2xl rounded-tr-md p-3 shadow-lg border border-border/40">
                  <div className="w-7 h-7 rounded-full bg-gradient-to-br from-primary to-accent flex items-center justify-center flex-shrink-0">
                    <span className="text-[10px] text-primary-foreground font-bold">
                      {(msg.sender_name || 'م')[0]}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className="font-semibold text-xs bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">
                      {msg.sender_name || 'مجهول'}
                    </span>
                    <p className="text-foreground text-sm whitespace-pre-wrap break-words leading-relaxed mt-0.5">
                      {msg.message}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Message input */}
      <form 
        onSubmit={handleSendMessage}
        className="bg-gradient-to-t from-card via-card to-card/80 backdrop-blur-sm border-t border-border/30 p-4 relative z-10"
      >
        <div className="flex gap-2 max-w-lg mx-auto">
          <Input
            type="text"
            placeholder="اكتب رسالتك... 💭"
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            className="flex-1 h-12 bg-background/70 border-border/50 rounded-full px-5 focus:ring-2 focus:ring-primary/30 transition-all text-base"
            maxLength={500}
            disabled={isSending}
          />
          <Button 
            type="submit" 
            size="icon"
            disabled={!newMessage.trim() || isSending}
            className="w-12 h-12 rounded-full bg-gradient-to-r from-primary to-accent hover:opacity-90 transition-all shadow-lg hover:shadow-xl hover:scale-105 disabled:opacity-50 disabled:scale-100"
          >
            <Send className="w-5 h-5" />
          </Button>
        </div>
      </form>
    </div>
  );
}
