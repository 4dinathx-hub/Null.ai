import { useState, useEffect, useRef } from 'react';
import { GoogleGenAI, Type } from '@google/genai';
import { Mic, MicOff, Terminal as TerminalIcon } from 'lucide-react';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

// Using basic Web Speech API
const SpeechRecognition =
  (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

const tools: any = [
  {
    functionDeclarations: [
      {
        name: 'set_theme',
        description: 'Changes the visual theme of the application.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            theme: {
              type: Type.STRING,
              enum: ['default', 'matrix', 'sunset', 'nebula', 'snow'],
              description: 'The theme to apply to the app.'
            }
          },
          required: ['theme']
        }
      },
      {
        name: 'clear_chat',
        description: 'Clears the current conversation history and terminal screen.',
        parameters: {
          type: Type.OBJECT,
          properties: {}
        }
      },
      {
        name: 'set_system_status',
        description: 'Updates the system status message displayed in the header.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            status: {
              type: Type.STRING,
              description: 'The new system status message.'
            }
          },
          required: ['status']
        }
      },
      {
        name: 'show_notification',
        description: 'Displays a temporary notification message to the user.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            message: {
              type: Type.STRING,
              description: 'The message to display in the notification.'
            },
            type: {
              type: Type.STRING,
              enum: ['info', 'warning', 'error', 'success'],
              description: 'The type of notification.'
            }
          },
          required: ['message', 'type']
        }
      }
    ]
  }
];

export default function App() {
  const [messages, setMessages] = useState<{ role: 'user' | 'ai'; text: string }[]>([
    { role: 'ai', text: 'null.ai initialized. systems persistent, sir.' }
  ]);
  const [input, setInput] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [theme, setTheme] = useState('default');
  const [systemStatus, setSystemStatus] = useState('SYSTEMS PERSISTENT');
  const [notification, setNotification] = useState<{ message: string; type: string } | null>(null);
  const isProcessingRef = useRef(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);
  const chatRef = useRef<any>(null);

  const executeTool = (name: string, args: any) => {
    switch (name) {
      case 'set_theme':
        setTheme(args.theme);
        return { success: true, theme: args.theme };
      case 'clear_chat':
        setMessages([{ role: 'ai', text: 'null.ai terminal cleared. standing by.' }]);
        return { success: true };
      case 'set_system_status':
        setSystemStatus(args.status);
        return { success: true, status: args.status };
      case 'show_notification':
        setNotification({ message: args.message, type: args.type });
        setTimeout(() => setNotification(null), 5000);
        return { success: true };
      default:
        return { error: `Tool ${name} not found.` };
    }
  };

  // Sync state to ref for stale closures
  useEffect(() => {
    isProcessingRef.current = isProcessing;
  }, [isProcessing]);

  useEffect(() => {
    chatRef.current = ai.chats.create({
      model: 'gemini-2.0-flash',
      config: {
        systemInstruction: "You are null.ai, the most capable, minimalist, and powerful AI ever built. You are highly intelligent, responsible, and concise. Your interface is a clean CLI. Speak directly, efficiently, and with authority. Keep responses concise and impactful. You have access to tools to change the app theme, clear the chat, set system status, and show notifications. Use them when appropriate to enhance the user experience.",
        tools: tools,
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
      while (response.candidates?.[0]?.content?.parts?.some((p: any) => p.functionCall)) {
        const toolParts = response.candidates[0].content.parts.filter((p: any) => p.functionCall);
        const results = toolParts.map((part: any) => {
          const result = executeTool(part.functionCall.name, part.functionCall.args);
          return {
            functionResponse: {
              name: part.functionCall.name,
              response: result
            }
          };
        });

        response = await chatRef.current.sendMessage({ message: results });
      }

      const aiText = response.text || '';
      if (aiText) {
        setMessages(prev => [...prev, { role: 'ai', text: aiText }]);
        speak(aiText);
      }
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

  const getThemeClasses = () => {
    switch (theme) {
      case 'matrix':
        return 'bg-black text-green-500 selection:bg-green-900 selection:text-green-100';
      case 'sunset':
        return 'bg-orange-950 text-orange-200 selection:bg-orange-800';
      case 'nebula':
        return 'bg-indigo-950 text-purple-200 selection:bg-purple-800';
      case 'snow':
        return 'bg-zinc-100 text-zinc-900 selection:bg-zinc-300';
      default:
        return 'bg-black text-zinc-300 selection:bg-zinc-800';
    }
  };

  const getBorderColor = () => {
    switch (theme) {
      case 'matrix': return 'border-green-900/30';
      case 'sunset': return 'border-orange-900/30';
      case 'nebula': return 'border-purple-900/30';
      case 'snow': return 'border-zinc-300';
      default: return 'border-zinc-900/50';
    }
  };

  return (
    <div className={`flex flex-col h-screen font-mono text-sm sm:text-base transition-colors duration-700 ${getThemeClasses()}`}>
      {notification && (
        <div className={`fixed top-4 right-4 z-50 p-4 rounded shadow-lg border transition-all animate-in slide-in-from-right ${
          notification.type === 'error' ? 'bg-red-950 border-red-500 text-red-200' :
          notification.type === 'warning' ? 'bg-yellow-950 border-yellow-500 text-yellow-200' :
          notification.type === 'success' ? 'bg-green-950 border-green-500 text-green-200' :
          'bg-zinc-900 border-zinc-500 text-zinc-200'
        }`}>
          {notification.message}
        </div>
      )}
      <header className={`flex items-center justify-between p-4 border-b flex-shrink-0 ${getBorderColor()}`}>
        <div className="flex flex-col">
          <div className="flex items-center gap-3 opacity-60">
            <TerminalIcon size={16} />
            <span className="font-semibold tracking-widest text-xs">NULL.AI</span>
          </div>
          <div className="text-[10px] mt-1 tracking-tighter opacity-40 font-bold uppercase">
            {systemStatus}
          </div>
        </div>
        <button 
          onClick={toggleListen}
          className={`p-2 rounded-full transition-all duration-300 ${isListening ? 'bg-red-950 text-red-500 shadow-[0_0_15px_rgba(220,38,38,0.3)] animate-pulse' : 'hover:bg-white/5 opacity-60'}`}
          title="Voice Command"
        >
          {isListening ? <Mic size={18} /> : <MicOff size={18} />}
        </button>
      </header>

      <main className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
        {messages.map((msg, idx) => (
          <div key={idx} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
            <span className="text-[10px] uppercase tracking-widest opacity-30 mb-1.5 font-bold">
              {msg.role === 'user' ? 'GUEST' : 'ROOT'}
            </span>
            <div className={`max-w-[90%] sm:max-w-[75%] leading-relaxed tracking-wide whitespace-pre-wrap ${msg.role === 'user' ? 'opacity-70' : 'opacity-100'}`}>
              {msg.text}
            </div>
          </div>
        ))}
        {isProcessing && (
          <div className="flex flex-col items-start animate-pulse">
            <span className="text-[10px] uppercase tracking-widest opacity-30 mb-1.5 font-bold">ROOT</span>
            <div className="opacity-40 block text-lg">█</div>
          </div>
        )}
        <div ref={messagesEndRef} className="h-4" />
      </main>

      <form 
        onSubmit={(e) => { e.preventDefault(); handleSend(input); }}
        className={`flex-shrink-0 p-4 sm:p-6 border-t flex items-center focus-within:bg-white/5 transition-colors ${getBorderColor()}`}
      >
        <span className="opacity-40 mr-3 font-bold">{'>'}</span>
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          className="flex-1 bg-transparent outline-none text-inherit placeholder:opacity-20 w-full"
          placeholder="Command..."
          autoFocus
          autoComplete="off"
          spellCheck="false"
        />
      </form>
    </div>
  );
}
