"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Mic,
  Send,
  UserCircle,
  Brain,
  Moon,
  Sun,
  PlusCircle,
  MessageSquare,
  Trash2,
  Reply,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  X,
} from "lucide-react";

/**
 * ManifestAI - Chat UI with threaded replies, voice auto-send, and sidebar chat history.
 *
 * Single-file client component for Next.js App Router (put in src/app/page.tsx).
 */

// -------------------- Types --------------------
type Message = {
  id: string;
  text: string;
  sender: "user" | "ai";
  createdAt: number;
  replyTo?: string | null; // id of message being replied to (supports chains)
};

type Chat = {
  id: string;
  title: string; // derived from first user message
  messages: Message[];
};

// -------------------- Helper utils --------------------
const uid = () =>
  (typeof crypto !== "undefined" && crypto.randomUUID && crypto.randomUUID()) ||
  `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

const truncate = (s: string, n = 40) =>
  s.length > n ? s.slice(0, n).trimEnd() + "…" : s;

// -------------------- Component --------------------
export default function ManifestAIPage() {
  // Chats & UI state
  const [chats, setChats] = useState<Chat[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [isDark, setIsDark] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  // Voice / recognition
  const [isRecording, setIsRecording] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);
  const silenceTimerRef = useRef<number | null>(null);

  // Replying
  const [replyTargetId, setReplyTargetId] = useState<string | null>(null);

  // scrolling
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // On mount: load chats from localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem("manifestai_chats_v1");
      if (raw) {
        const parsed: Chat[] = JSON.parse(raw);
        setChats(parsed);
        if (parsed.length > 0) setActiveChatId(parsed[0].id); // newest first
      }
    } catch {
      // ignore parse errors
    }
  }, []);

  // Persist chats when changed
  useEffect(() => {
    localStorage.setItem("manifestai_chats_v1", JSON.stringify(chats));
  }, [chats]);

  // set theme class on html
  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDark);
  }, [isDark]);

  // auto scroll on messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeChatId, chats]);

  const activeChat = chats.find((c) => c.id === activeChatId) ?? null;

  // -------------------- Chat operations --------------------
  const createNewChat = (seedTitle?: string) => {
    const newChat: Chat = {
      id: uid(),
      title: seedTitle ? truncate(seedTitle, 30) : "New chat",
      messages: [],
    };
    setChats((prev) => [newChat, ...prev]);
    setActiveChatId(newChat.id);
    setInput("");
    setReplyTargetId(null);
  };

  const deleteChat = (chatId: string) => {
    setChats((prev) => {
      const filtered = prev.filter((c) => c.id !== chatId);
      // If we deleted the active chat, set next one as active (or null)
      if (chatId === activeChatId) {
        setActiveChatId(filtered[0]?.id ?? null);
      }
      return filtered;
    });
  };

  const addMessageToActive = (msg: Message) => {
    if (!activeChatId) {
      // create chat if none
      createNewChat(msg.text);
      // after creation, add message to the new chat (we created the chat as first element)
      setTimeout(() => {
        const top = (localStorage.getItem("manifestai_chats_v1") &&
          JSON.parse(localStorage.getItem("manifestai_chats_v1") || "[]")[0]) || null;
        // fallback: just push to first chat in state
        setChats((prev) =>
          prev.map((c, i) =>
            i === 0 ? { ...c, messages: [...c.messages, msg] } : c
          )
        );
      }, 0);
      return;
    }

    setChats((prev) =>
      prev.map((c) =>
        c.id === activeChatId
          ? {
              ...c,
              // if first user message, also set title from snippet
              title:
                c.messages.length === 0 && msg.sender === "user"
                  ? truncate(msg.text, 30)
                  : c.title,
              messages: [...c.messages, msg],
            }
          : c
      )
    );
  };

  // -------------------- Simulated AI --------------------
  const simulatedAIReply = (userText: string, replyTo?: string | null) => {
    // simple canned response with echo + context
    return `Reflecting on "${userText}". Here's a helpful follow-up — try giving more details or specifying the timeframe.`;
  };

  // -------------------- Send message --------------------
  const handleSend = (text?: string) => {
    const content = (text ?? input).trim();
    if (!content) return;

    // Ensure there's an active chat
    if (!activeChat) {
      createNewChat(content);
      // wait for creation then push - simpler: create then push synchronously by using newly created chat
      const newChat: Chat = {
        id: uid(),
        title: truncate(content, 30),
        messages: [],
      };
      setChats((prev) => [newChat, ...prev]);
      setActiveChatId(newChat.id);
      // then continue
      const userMsg: Message = {
        id: uid(),
        text: content,
        sender: "user",
        createdAt: Date.now(),
        replyTo: replyTargetId ?? null,
      };
      setChats((prev) =>
        prev.map((c) =>
          c.id === newChat.id ? { ...c, messages: [...c.messages, userMsg] } : c
        )
      );
      setInput("");
      setReplyTargetId(null);

      // AI response
      setTimeout(() => {
        const aiMsg: Message = {
          id: uid(),
          text: simulatedAIReply(content, userMsg.id),
          sender: "ai",
          createdAt: Date.now(),
          replyTo: null,
        };
        setChats((prev) =>
          prev.map((c) =>
            c.id === newChat.id ? { ...c, messages: [...c.messages, aiMsg] } : c
          )
        );
      }, 900);
      return;
    }

    // Normal flow: activeChat exists
    const userMsg: Message = {
      id: uid(),
      text: content,
      sender: "user",
      createdAt: Date.now(),
      replyTo: replyTargetId ?? null,
    };

    addMessageToActive(userMsg);

    // Clear input and reply target
    setInput("");
    setReplyTargetId(null);

    // AI reply simulated after a short delay
    setTimeout(() => {
      const aiMsg: Message = {
        id: uid(),
        text: simulatedAIReply(content, userMsg.id),
        sender: "ai",
        createdAt: Date.now(),
        replyTo: userMsg.id, // AI often replies referencing the user's message
      };
      addMessageToActive(aiMsg);
    }, 1000);
  };

  // -------------------- Reply chain helpers --------------------
  const findMessageById = (id?: string | null) => {
    if (!id || !activeChat) return null;
    return activeChat.messages.find((m) => m.id === id) ?? null;
  };

  const buildReplyChain = (msgId?: string | null, depth = 0): Message[] => {
    // Recursively build chain up (msg -> its replyTo -> its replyTo ...) up to some limit
    const chain: Message[] = [];
    let currentId = msgId ?? null;
    while (currentId && chain.length < 5) {
      const m = findMessageById(currentId);
      if (!m) break;
      chain.unshift(m); // build from oldest -> newest
      currentId = m.replyTo ?? null;
      // if replied to a message in previous chat, stop
    }
    return chain;
  };

  // -------------------- Voice recognition with silence auto-send --------------------
  useEffect(() => {
    // instantiate SpeechRecognition once if available
    if (typeof window === "undefined") return;

    const SR =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      setSpeechError("Speech recognition not supported in this browser.");
      return;
    }

    const recognition = new SR();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "en-US";

    recognition.onresult = (event: any) => {
      // build transcript from results
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const r = event.results[i];
        interim += r[0].transcript;
      }
      // update input with interim tone
      setInput((prev) => {
        // replace with interim to avoid growing duplicates — keep interim only
        return interim;
      });

      // reset silence timer -> auto send after 2s silence
      if (silenceTimerRef.current) {
        window.clearTimeout(silenceTimerRef.current);
      }
      silenceTimerRef.current = window.setTimeout(() => {
        const text = interim.trim();
        if (text) {
          // stop recognition and send
          try {
            recognition.stop();
          } catch {}
          setIsRecording(false);
          handleSend(text);
        }
      }, 2000);
    };

    recognition.onerror = (ev: any) => {
      setSpeechError(`Speech error: ${ev.error}`);
      setIsRecording(false);
    };

    recognition.onend = () => {
      setIsRecording(false);
    };

    recognitionRef.current = recognition;

    return () => {
      // cleanup
      try {
        recognition.stop();
      } catch {}
      recognitionRef.current = null;
      if (silenceTimerRef.current) window.clearTimeout(silenceTimerRef.current);
    };
  }, [activeChatId, chats]); // reinit if chat changes (keeps references correct)

  const toggleRecording = () => {
    if (!recognitionRef.current) {
      setSpeechError("Speech recognition not available.");
      return;
    }
    if (isRecording) {
      try {
        recognitionRef.current.stop();
      } catch {}
      setIsRecording(false);
    } else {
      setSpeechError(null);
      try {
        recognitionRef.current.start();
        setIsRecording(true);
      } catch (e: any) {
        setSpeechError("Could not start microphone. Please allow permissions.");
        setIsRecording(false);
      }
    }
  };

  // -------------------- Message rendering --------------------
  const renderReplyPreview = () => {
    if (!replyTargetId) return null;
    const chain = buildReplyChain(replyTargetId); // chain oldest -> newest target
    return (
      <div className="mb-2 mx-4">
        <div className="flex items-start gap-2 bg-gray-100 dark:bg-gray-800 rounded-md p-2 border border-gray-200 dark:border-gray-700">
          <div className="flex-1">
            {chain.map((m, idx) => (
              <div
                key={m.id}
                className={`text-xs ${
                  m.sender === "user" ? "text-blue-700" : "text-gray-700 dark:text-gray-200"
                } ${idx < chain.length - 1 ? "opacity-80" : "font-medium"}`}
              >
                {idx === 0 ? "In reply to:" : ""}
                <div className="mt-1">{truncate(m.text, 120)}</div>
              </div>
            ))}
          </div>
          <button
            onClick={() => setReplyTargetId(null)}
            className="p-1 rounded-md hover:bg-gray-200 dark:hover:bg-gray-700"
            aria-label="Cancel reply"
          >
            <X size={14} />
          </button>
        </div>
      </div>
    );
  };

  // -------------------- Chat list & message action helpers --------------------
  const handleReplyClick = (messageId: string) => {
    setReplyTargetId(messageId);
    // focus input (if present)
    const el = document.querySelector<HTMLInputElement>("#manifest-input");
    el?.focus();
  };

  // -------------------- JSX --------------------
  return (
    <div className="flex h-screen bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100">
      {/* Sidebar */}
      <aside
        className={`flex flex-col border-r border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 transition-all ${
          sidebarOpen ? "w-72" : "w-16"
        }`}
      >
        <div className="flex items-center justify-between p-4">
          <div className="flex items-center gap-2">
            <Brain className="text-blue-500" size={20} />
            {sidebarOpen && <span className="font-semibold">ManifestAI</span>}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setSidebarOpen((s) => !s)}
              className="p-1 hover:bg-gray-200 dark:hover:bg-gray-700 rounded"
              title="Toggle"
            >
              {sidebarOpen ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
            </button>
          </div>
        </div>

        <div className="px-3">
          <button
            onClick={() => createNewChat()}
            className="w-full flex items-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition"
            title="New chat"
          >
            <PlusCircle size={16} />
            {sidebarOpen && <span>New chat</span>}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-2">
          {chats.length === 0 ? (
            <div className="p-3 text-sm text-gray-500">No conversations yet</div>
          ) : (
            chats.map((chat) => (
              <div
                key={chat.id}
                onClick={() => setActiveChatId(chat.id)}
                className={`flex items-center justify-between gap-2 p-3 rounded-md cursor-pointer ${
                  activeChatId === chat.id
                    ? "bg-blue-600 text-white"
                    : "hover:bg-gray-100 dark:hover:bg-gray-700"
                }`}
                title={chat.title}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <MessageSquare size={16} />
                  <div className="text-sm truncate min-w-0">{chat.title}</div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteChat(chat.id);
                    }}
                    className={`p-1 rounded hover:bg-gray-200 dark:hover:bg-gray-700`}
                    title="Delete chat"
                  >
                    <Trash2 size={14} />
                  </button>

                  {sidebarOpen ? null : <MoreHorizontal size={14} />}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Bottom area: account/login placeholder */}
        <div className="p-3 border-t border-gray-200 dark:border-gray-700">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <UserCircle size={26} />
              {sidebarOpen && <div className="text-sm">Account</div>}
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setIsDark((d) => !d)}
                className="p-2 rounded hover:bg-gray-200 dark:hover:bg-gray-700"
                title="Toggle theme"
              >
                {isDark ? <Sun size={16} /> : <Moon size={16} />}
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main chat area */}
      <main className="flex-1 flex flex-col">
        {/* Header */}
        <header className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-semibold">
              {activeChat ? activeChat.title : "ManifestAI — your chat space"}
            </h2>
            <div className="text-sm text-gray-500">{activeChat ? `${activeChat.messages.length} messages` : ""}</div>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-sm text-gray-500 hidden md:block">Preview / Demo</div>
            <div className="flex items-center gap-2">
              {/* account placeholder */}
              <div className="relative">
                <button className="flex items-center gap-2 px-3 py-1 rounded hover:bg-gray-100 dark:hover:bg-gray-700">
                  <UserCircle size={20} />
                  <span className="hidden sm:inline text-sm">Guest</span>
                </button>
                {/* NOTE: you can integrate your friend's login by replacing this placeholder */}
              </div>
            </div>
          </div>
        </header>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-gradient-to-b from-white to-gray-50 dark:from-gray-900 dark:to-gray-900">
          {!activeChat ? (
            <div className="text-center text-gray-500 mt-24">
              <p className="mb-2 text-xl font-medium">Start a conversation</p>
              <p className="text-sm">Click "New chat" on the left or speak using the mic below.</p>
            </div>
          ) : (
            <>
              {activeChat.messages.map((m) => {
                const replied = activeChat.messages.find((x) => x.id === m.replyTo) ?? null;
                const chain = m.replyTo ? buildReplyChainForRender(activeChat, m.replyTo) : [];
                return (
                  <div
                    key={m.id}
                    className={`flex ${m.sender === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-2xl p-3 rounded-2xl relative ${
                        m.sender === "user"
                          ? "bg-blue-600 text-white rounded-br-none"
                          : "bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-gray-100 rounded-bl-none"
                      }`}
                    >
                      {/* If this message replies to another, show small inline chain */}
                      {chain.length > 0 && (
                        <div className="mb-2 p-2 rounded border-l-2 border-gray-300 dark:border-gray-700 text-xs bg-white dark:bg-gray-900">
                          {chain.map((cm, idx) => (
                            <div key={cm.id} className="truncate">
                              <span className="opacity-80">{idx === 0 ? "In reply to: " : ""}</span>
                              <span className="font-medium">{truncate(cm.text, 120)}</span>
                              {idx < chain.length - 1 && <span className="text-xs opacity-60"> ↳ </span>}
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="whitespace-pre-wrap">{m.text}</div>

                      {/* actions: reply (for ai messages and user messages as well) */}
                      <div className="absolute -bottom-6 right-3 flex items-center gap-2">
                        <button
                          onClick={() => handleReplyClick(m.id)}
                          className="text-xs flex items-center gap-1 text-blue-500 hover:underline"
                        >
                          <Reply size={14} /> Reply
                        </button>
                        <button
                          onClick={() => {
                            // allow deleting single message: remove message by id
                            // confirm quick delete
                            if (!confirm("Delete this message?")) return;
                            setChats((prev) =>
                              prev.map((c) =>
                                c.id === activeChat.id
                                  ? { ...c, messages: c.messages.filter((mm) => mm.id !== m.id) }
                                  : c
                              )
                            );
                          }}
                          className="text-xs text-gray-400 hover:text-red-500 ml-2"
                          title="Delete message"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </>
          )}
        </div>

        {/* Reply preview */}
        {renderReplyPreview()}

        {/* Input area */}
        <footer className="p-4 border-t border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800">
          {speechError && <div className="text-sm text-red-500 mb-2">{speechError}</div>}
          <div className="flex items-center gap-3 max-w-5xl mx-auto">
            <button
              onClick={toggleRecording}
              className={`p-3 rounded-full ${isRecording ? "bg-red-500 text-white" : "bg-gray-100 dark:bg-gray-700"}`}
              title={isRecording ? "Stop recording" : "Start voice input"}
            >
              <Mic size={18} />
            </button>

            <input
              id="manifest-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder={activeChat ? "Send a message..." : "Create a new chat first (click New chat)"}
              className="flex-1 rounded-xl px-4 py-3 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 focus:outline-none"
            />

            <button
              onClick={() => handleSend()}
              className={`p-3 rounded-full ${input.trim() ? "bg-blue-600 text-white" : "bg-gray-300 text-gray-500"}`}
              disabled={!input.trim()}
              title="Send"
            >
              <Send size={16} />
            </button>
          </div>
        </footer>
      </main>
    </div>
  );
}

// -------------------- Small helpers used in render --------------------

// Build reply chain for rendering given an active chat and a starting replyTo id
function buildReplyChainForRender(chat: Chat, startId: string | undefined | null): Message[] {
  if (!startId) return [];
  const chain: Message[] = [];
  let currentId = startId || null;
  const maxDepth = 5;
  let iterations = 0;
  while (currentId && iterations < maxDepth) {
    const m = chat.messages.find((x) => x.id === currentId) ?? null;
    if (!m) break;
    chain.unshift(m); // older first
    currentId = m.replyTo ?? null;
    iterations++;
  }
  return chain;
}

// same as buildReplyChain used in preview (but defined here for scope)
function buildReplyChain(activeChat: Chat | null, msgId?: string | null): Message[] {
  if (!activeChat || !msgId) return [];
  const chain: Message[] = [];
  let currentId = msgId;
  const maxDepth = 5;
  while (currentId) {
    const msg = activeChat.messages.find((m) => m.id === currentId);
    if (!msg) break;
    chain.unshift(msg);
    if (!msg.replyTo) break;
    currentId = msg.replyTo;
    if (chain.length >= maxDepth) break;
  }
  return chain;
}
