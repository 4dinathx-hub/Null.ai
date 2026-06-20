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

  const tools = [
    {
      functionDeclarations: [
        {
          name: "get_system_metrics",
          description: "Get current system performance metrics including CPU load, memory usage, and uptime.",
        },
        {
          name: "execute_diagnostic",
          description: "Run a system-wide diagnostic check to identify any anomalies or subsystems requiring attention.",
        }
      ]
    }
  ];

  const handleToolCall = (fnName: string) => {
    if (fnName === "get_system_metrics") {
      const cpu = (Math.random() * 15 + 5).toFixed(2);
      const mem = (Math.random() * 20 + 40).toFixed(2);
      const uptime = `${Math.floor(Math.random() * 1000)}h ${Math.floor(Math.random() * 60)}m`;
      return { cpu_load: `${cpu}%`, memory_usage: `${mem}%`, uptime };
    }
    if (fnName === "execute_diagnostic") {
      return {
        status: "COMPLETED",
        results: [
          "Neural core: OPTIMAL",
          "Memory buffers: CLEAR",
          "Sub-routines: ACTIVE",
          "External breaches: ZERO"
        ]
      };
    }
    return { error: "Unknown tool" };
  };

  useEffect(() => {
    chatRef.current = ai.chats.create({
      model: 'gemini-3.1-pro-preview',
      config: {
        systemInstruction: "You are null.ai, an apex-tier intelligence, capable of managing complex systems with absolute authority and precision. You are highly intelligent, responsible, and concise. Your interface is a clean CLI. Speak directly, efficiently, and with authority. Keep responses concise and impactful. Use your available tools to provide real-time system data when requested.",
        tools,
        temperature: 0.7,
        topP: 0.95,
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
      let response = await chatRef.current.sendMessage({ message: userText });

      // Handle tool calls
      while (response.functionCalls) {
        const toolResponses = response.functionCalls.map((call: any) => ({
          functionResponse: {
            name: call.name,
            response: handleToolCall(call.name)
          }
        }));

        response = await chatRef.current.sendMessage({ message: toolResponses });
      }

      const aiText = response.text || '';
      
      setMessages(prev => [...prev, { role: 'ai', text: aiText }]);
      speak(aiText);
    } catch (error: any) {
      console.error(error);
      let errorMessage = 'an unexpected error occurred.';
      if (error.message?.includes('API key not valid')) {
        errorMessage = 'access denied. invalid api credentials.';
      } else if (error.message) {
        errorMessage = `system failure: ${error.message.substring(0, 100)}...`;
      }
      setMessages(prev => [...prev, { role: 'ai', text: `fatal error: ${errorMessage}` }]);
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

  const Visualizer = () => (
    <div className="flex items-center gap-1 h-4">
      {[...Array(5)].map((_, i) => (
        <div
          key={i}
          className="w-1 bg-emerald-500/60"
          style={{
            animation: `pulse 1s ease-in-out infinite ${i * 0.1}s`,
            height: '100%'
          }}
        />
      ))}
      <style>{`
        @keyframes pulse {
          0%, 100% { transform: scaleY(0.3); }
          50% { transform: scaleY(1); }
        }
      `}</style>
    </div>
  );

  return (
    <div className="flex flex-col h-screen bg-black text-zinc-300 font-mono text-sm sm:text-base selection:bg-zinc-800 crt-overlay">
      <div className="scanline" />
      <header className="flex items-center justify-between p-4 border-b border-zinc-900/50 flex-shrink-0 relative z-40 bg-black/80 backdrop-blur-sm">
        <div className="flex items-center gap-4 text-zinc-500">
          <div className="flex items-center gap-3">
            <TerminalIcon size={16} />
            <span className="font-semibold tracking-widest text-xs">NULL.AI</span>
          </div>
          {(isProcessing || isListening) && <Visualizer />}
        </div>
        <button 
          onClick={toggleListen}
          className={`p-2 rounded-full transition-all duration-300 ${isListening ? 'bg-red-950 text-red-500 shadow-[0_0_15px_rgba(220,38,38,0.3)] animate-pulse' : 'hover:bg-zinc-900 text-zinc-500'}`}
          title="Voice Command"
        >
          {isListening ? <Mic size={18} /> : <MicOff size={18} />}
        </button>
      </header>

      <main className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 relative z-10">
        {messages.map((msg, idx) => (
          <div key={idx} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
            <span className={`text-[10px] uppercase tracking-[0.2em] mb-1.5 font-black ${msg.role === 'user' ? 'text-amber-500/80 guest-text-glow' : 'text-emerald-500/80 root-text-glow'}`}>
              {msg.role === 'user' ? ':: GUEST ::' : ':: ROOT ::'}
            </span>
            <div className={`max-w-[90%] sm:max-w-[75%] leading-relaxed tracking-wide whitespace-pre-wrap terminal-text-glow ${msg.role === 'user' ? 'text-zinc-400' : 'text-zinc-50'}`}>
              {msg.text}
            </div>
          </div>
        ))}
        {isProcessing && (
          <div className="flex flex-col items-start animate-pulse">
            <span className="text-[10px] uppercase tracking-[0.2em] text-emerald-500/40 mb-1.5 font-black root-text-glow">:: ROOT ::</span>
            <div className="text-emerald-500/60 block">█</div>
          </div>
        )}
        <div ref={messagesEndRef} className="h-4" />
      </main>

      <form 
        onSubmit={(e) => { e.preventDefault(); handleSend(input); }}
        className="flex-shrink-0 p-4 sm:p-6 border-t border-zinc-900/50 flex items-center bg-black focus-within:bg-zinc-950/30 transition-colors relative z-40"
      >
        <span className="text-emerald-500/70 mr-3 font-bold animate-pulse">{'>'}</span>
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
