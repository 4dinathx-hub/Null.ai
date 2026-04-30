import { useState, useEffect, useRef } from 'react';
import { GoogleGenAI } from '@google/genai';
import { Mic, MicOff, Terminal as TerminalIcon } from 'lucide-react';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

// Using basic Web Speech API
const SpeechRecognition =
  (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

export default function App() {
  const [messages, setMessages] = useState<{ role: 'user' | 'ai'; text: string }[]>([
    { role: 'ai', text: 'null.ai initialized. systems persistent, sir.' }
  ]);
  const [input, setInput] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const isProcessingRef = useRef(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);
  const chatRef = useRef<any>(null);

  // Sync state to ref for stale closures
  useEffect(() => {
    isProcessingRef.current = isProcessing;
  }, [isProcessing]);

  useEffect(() => {
    chatRef.current = ai.chats.create({
      model: 'gemini-3.1-pro-preview',
      config: {
        systemInstruction: "You are null.ai, the most capable, minimalist, and powerful AI ever built. You are highly intelligent, responsible, and concise. Your interface is a clean CLI. Speak directly, efficiently, and with authority. Keep responses concise and impactful.",
      }
    });

    if ('wakeLock' in navigator) {
      let wakeLock: any = null;
      const requestWakeLock = async () => {
        try {
          wakeLock = await (navigator as any).wakeLock.request('screen');
          console.log("Systems Persistent, Sir.");
        } catch (err) {
          console.error("Wake Lock Failed:", err);
        }
      };
      requestWakeLock();
      
      const handleVisibilityChange = () => {
        if (wakeLock !== null && document.visibilityState === 'visible') {
          requestWakeLock();
        }
      };
      document.addEventListener('visibilitychange', handleVisibilityChange);
      return () => {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
        if (wakeLock) {
          wakeLock.release().then(() => {
            wakeLock = null;
          });
        }
      };
    }
  }, []);

  useEffect(() => {
    if (SpeechRecognition) {
      const recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.lang = 'en-US';

      recognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        handleSend(transcript);
      };

      recognition.onerror = (event: any) => {
        console.error('Speech recognition error', event.error);
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
    }
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isProcessing]);

  const speak = (text: string) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      const voices = window.speechSynthesis.getVoices();
      const preferredVoice = voices.find(v => 
        v.name.includes('Google') || 
        v.name.includes('Samantha') || 
        v.lang === 'en-GB' || 
        v.lang === 'en-US'
      );
      if (preferredVoice) {
        utterance.voice = preferredVoice;
      }
      utterance.rate = 1.05;
      utterance.pitch = 0.95;
      window.speechSynthesis.speak(utterance);
    }
  };

  const handleSend = async (text: string) => {
    if (!text.trim() || isProcessingRef.current) return;

    const userText = text.trim();
    setInput('');
    setMessages(prev => [...prev, { role: 'user', text: userText }]);
    setIsProcessing(true);

    try {
      const response = await chatRef.current.sendMessage({ message: userText });
      const aiText = response.text || '';
      
      setMessages(prev => [...prev, { role: 'ai', text: aiText }]);
      speak(aiText);
    } catch (error: any) {
      console.error(error);
      setMessages(prev => [...prev, { role: 'ai', text: `fatal error: ${error.message}` }]);
    } finally {
      setIsProcessing(false);
    }
  };

  const toggleListen = () => {
    if (isListening) {
      recognitionRef.current?.stop();
    } else {
      try {
        recognitionRef.current?.start();
        setIsListening(true);
      } catch (e) {
        console.error("Microphone error:", e);
      }
    }
  };

  return (
    <div className="flex flex-col h-screen bg-black text-zinc-300 font-mono text-sm sm:text-base selection:bg-zinc-800">
      <header className="flex items-center justify-between p-4 border-b border-zinc-900/50 flex-shrink-0">
        <div className="flex items-center gap-3 text-zinc-500">
          <TerminalIcon size={16} />
          <span className="font-semibold tracking-widest text-xs">NULL.AI</span>
        </div>
        <button 
          onClick={toggleListen}
          className={`p-2 rounded-full transition-all duration-300 ${isListening ? 'bg-red-950 text-red-500 shadow-[0_0_15px_rgba(220,38,38,0.3)] animate-pulse' : 'hover:bg-zinc-900 text-zinc-500'}`}
          title="Voice Command"
        >
          {isListening ? <Mic size={18} /> : <MicOff size={18} />}
        </button>
      </header>

      <main className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
        {messages.map((msg, idx) => (
          <div key={idx} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
            <span className="text-[10px] uppercase tracking-widest text-zinc-700 mb-1.5 font-bold">
              {msg.role === 'user' ? 'GUEST' : 'ROOT'}
            </span>
            <div className={`max-w-[90%] sm:max-w-[75%] leading-relaxed tracking-wide whitespace-pre-wrap ${msg.role === 'user' ? 'text-zinc-400' : 'text-zinc-100'}`}>
              {msg.text}
            </div>
          </div>
        ))}
        {isProcessing && (
          <div className="flex flex-col items-start animate-pulse">
            <span className="text-[10px] uppercase tracking-widest text-zinc-700 mb-1.5 font-bold">ROOT</span>
            <div className="text-zinc-600 block">█</div>
          </div>
        )}
        <div ref={messagesEndRef} className="h-4" />
      </main>

      <form 
        onSubmit={(e) => { e.preventDefault(); handleSend(input); }}
        className="flex-shrink-0 p-4 sm:p-6 border-t border-zinc-900/50 flex items-center bg-black focus-within:bg-zinc-950/30 transition-colors"
      >
        <span className="text-zinc-600 mr-3 font-bold">{'>'}</span>
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          className="flex-1 bg-transparent outline-none text-zinc-100 placeholder-zinc-800 w-full"
          placeholder="Command..."
          autoFocus
          autoComplete="off"
          spellCheck="false"
        />
      </form>
    </div>
  );
}
