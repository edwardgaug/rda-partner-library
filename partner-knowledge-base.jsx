import { useState, useRef, useEffect, useCallback } from "react";

const STORAGE_KEY = "pkb-documents";
const CHAT_KEY = "pkb-chat-history";

const COLORS = {
  bg: "var(--color-background-primary)",
  bgSecondary: "var(--color-background-secondary)",
  bgTertiary: "var(--color-background-tertiary)",
  border: "var(--color-border-tertiary)",
  borderSecondary: "var(--color-border-secondary)",
  text: "var(--color-text-primary)",
  textSecondary: "var(--color-text-secondary)",
  textTertiary: "var(--color-text-tertiary)",
  info: "var(--color-background-info)",
  infoText: "var(--color-text-info)",
  success: "var(--color-background-success)",
  successText: "var(--color-text-success)",
};

function FileIcon({ type }) {
  const map = {
    pdf: { bg: "#FAECE7", color: "#993C1D", label: "PDF" },
    pptx: { bg: "#FAEEDA", color: "#854F0B", label: "PPT" },
    ppt: { bg: "#FAEEDA", color: "#854F0B", label: "PPT" },
    png: { bg: "#E1F5EE", color: "#0F6E56", label: "IMG" },
    jpg: { bg: "#E1F5EE", color: "#0F6E56", label: "IMG" },
    jpeg: { bg: "#E1F5EE", color: "#0F6E56", label: "IMG" },
    gif: { bg: "#E1F5EE", color: "#0F6E56", label: "IMG" },
    webp: { bg: "#E1F5EE", color: "#0F6E56", label: "IMG" },
  };
  const style = map[type?.toLowerCase()] || { bg: "#EEEDFE", color: "#3C3489", label: "DOC" };
  return (
    <div style={{
      width: 36, height: 36, borderRadius: 8,
      background: style.bg, color: style.color,
      display: "flex", alignItems: "center", justifyContent: "center",
      fontSize: 10, fontWeight: 500, letterSpacing: "0.04em", flexShrink: 0,
    }}>{style.label}</div>
  );
}

function Spinner() {
  return (
    <span style={{
      display: "inline-block", width: 14, height: 14,
      border: "2px solid var(--color-border-secondary)",
      borderTopColor: "var(--color-text-secondary)",
      borderRadius: "50%", animation: "spin 0.7s linear infinite",
    }} />
  );
}

async function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function extractTextFromFile(file) {
  const ext = file.name.split(".").pop().toLowerCase();
  if (["png", "jpg", "jpeg", "gif", "webp"].includes(ext)) {
    const b64 = await readFileAsBase64(file);
    return { type: "image", data: b64, mediaType: file.type || "image/png" };
  }
  if (ext === "pdf") {
    const b64 = await readFileAsBase64(file);
    return { type: "pdf", data: b64 };
  }
  // For pptx/ppt, we'll send as document with a note
  const b64 = await readFileAsBase64(file);
  return { type: "pptx", data: b64 };
}

export default function App() {
  const [docs, setDocs] = useState(() => {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"); } catch { return []; }
  });
  const [chatHistory, setChatHistory] = useState(() => {
    try { return JSON.parse(localStorage.getItem(CHAT_KEY) || "[]"); } catch { return []; }
  });
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [activeTab, setActiveTab] = useState("chat");
  const [dragOver, setDragOver] = useState(false);
  const [selectedPartner, setSelectedPartner] = useState("All");
  const [addingPartner, setAddingPartner] = useState(false);
  const [newPartnerName, setNewPartnerName] = useState("");
  const [partners, setPartners] = useState(() => {
    try { return JSON.parse(localStorage.getItem("pkb-partners") || '["Unassigned"]'); } catch { return ["Unassigned"]; }
  });
  const [uploadPartner, setUploadPartner] = useState("Unassigned");
  const fileInputRef = useRef(null);
  const chatBottomRef = useRef(null);
  const textareaRef = useRef(null);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(docs));
  }, [docs]);

  useEffect(() => {
    localStorage.setItem(CHAT_KEY, JSON.stringify(chatHistory));
    chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatHistory]);

  useEffect(() => {
    localStorage.setItem("pkb-partners", JSON.stringify(partners));
  }, [partners]);

  const filteredDocs = selectedPartner === "All"
    ? docs
    : docs.filter(d => d.partner === selectedPartner);

  const allPartners = ["All", ...partners];

  async function handleFiles(files) {
    const fileArr = Array.from(files);
    const allowed = fileArr.filter(f => {
      const ext = f.name.split(".").pop().toLowerCase();
      return ["pdf", "pptx", "ppt", "png", "jpg", "jpeg", "gif", "webp"].includes(ext);
    });
    if (!allowed.length) return;
    setUploading(true);
    const newDocs = [];
    for (const file of allowed) {
      try {
        const extracted = await extractTextFromFile(file);
        newDocs.push({
          id: crypto.randomUUID(),
          name: file.name,
          ext: file.name.split(".").pop().toLowerCase(),
          size: file.size,
          partner: uploadPartner,
          uploadedAt: new Date().toISOString(),
          fileData: extracted,
        });
      } catch (e) { console.error(e); }
    }
    setDocs(prev => [...prev, ...newDocs]);
    setUploading(false);
  }

  async function handleChat(e) {
    e.preventDefault();
    if (!query.trim() || loading) return;
    const userMsg = query.trim();
    setQuery("");
    const userEntry = { role: "user", content: userMsg, ts: Date.now() };
    const newHistory = [...chatHistory, userEntry];
    setChatHistory(newHistory);
    setLoading(true);

    try {
      const systemPrompt = `You are a knowledgeable sales and marketing assistant for a company. You have access to a library of partner collateral and documents. Your job is to help the sales and marketing team find information, answer questions, and surface key details from partner materials.

When answering, always:
- Be specific and cite which document(s) you're drawing from
- Format responses clearly with bullet points or sections when helpful
- Highlight key selling points, features, pricing, or differentiators when relevant
- If you're unsure or the documents don't contain the info, say so clearly
- Keep answers concise but complete

Available documents in the knowledge base:
${docs.length === 0 ? "No documents uploaded yet. Ask the user to upload partner collateral." : docs.map(d => `- "${d.name}" (Partner: ${d.partner}, Type: ${d.ext.toUpperCase()})`).join("\n")}`;

      // Build messages - include relevant doc content
      const relevantDocs = docs.filter(d =>
        selectedPartner === "All" || d.partner === selectedPartner
      ).slice(0, 5); // limit to 5 docs to stay within context

      const contentParts = [];

      // Add document content for image/pdf files
      for (const doc of relevantDocs) {
        if (doc.fileData?.type === "image") {
          contentParts.push({
            type: "image",
            source: { type: "base64", media_type: doc.fileData.mediaType, data: doc.fileData.data }
          });
          contentParts.push({ type: "text", text: `[Above image is from document: "${doc.name}", Partner: ${doc.partner}]` });
        } else if (doc.fileData?.type === "pdf") {
          contentParts.push({
            type: "document",
            source: { type: "base64", media_type: "application/pdf", data: doc.fileData.data }
          });
          contentParts.push({ type: "text", text: `[Above document is: "${doc.name}", Partner: ${doc.partner}]` });
        }
      }

      contentParts.push({ type: "text", text: userMsg });

      // Build conversation messages
      const messages = [];
      // Include recent chat history (last 6 turns)
      const recentHistory = newHistory.slice(-7, -1);
      for (const msg of recentHistory) {
        messages.push({ role: msg.role, content: msg.content });
      }
      // Add current message with docs
      messages.push({
        role: "user",
        content: contentParts.length > 1 ? contentParts : userMsg
      });

      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: 1000,
          system: systemPrompt,
          messages,
        }),
      });

      const data = await res.json();
      const text = data.content?.map(b => b.text || "").join("") || "Sorry, I couldn't generate a response.";
      setChatHistory(prev => [...prev, { role: "assistant", content: text, ts: Date.now() }]);
    } catch (err) {
      setChatHistory(prev => [...prev, {
        role: "assistant",
        content: "Something went wrong connecting to the AI. Please try again.",
        ts: Date.now(),
      }]);
    }
    setLoading(false);
  }

  function deleteDoc(id) {
    setDocs(prev => prev.filter(d => d.id !== id));
  }

  function clearChat() {
    setChatHistory([]);
  }

  function addPartner() {
    const name = newPartnerName.trim();
    if (!name || partners.includes(name)) return;
    setPartners(prev => [...prev, name]);
    setNewPartnerName("");
    setAddingPartner(false);
    setUploadPartner(name);
  }

  const docsByPartner = partners.reduce((acc, p) => {
    acc[p] = docs.filter(d => d.partner === p).length;
    return acc;
  }, {});

  return (
    <div style={{ fontFamily: "var(--font-sans)", minHeight: "100vh", background: "var(--color-background-tertiary)" }}>
      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        .msg-content p { margin: 0 0 8px; }
        .msg-content p:last-child { margin: 0; }
        .msg-content ul, .msg-content ol { margin: 4px 0 8px 0; padding-left: 20px; }
        .msg-content li { margin-bottom: 3px; }
        .tab-btn { background: none; border: none; cursor: pointer; padding: 8px 16px; font-size: 14px; font-weight: 500; color: var(--color-text-secondary); border-bottom: 2px solid transparent; transition: all 0.15s; }
        .tab-btn:hover { color: var(--color-text-primary); }
        .tab-btn.active { color: var(--color-text-primary); border-bottom-color: var(--color-text-primary); }
        .doc-row:hover { background: var(--color-background-secondary); }
        .del-btn { opacity: 0; transition: opacity 0.15s; background: none; border: none; cursor: pointer; color: var(--color-text-tertiary); font-size: 16px; padding: 4px 8px; }
        .del-btn:hover { color: var(--color-text-danger, #E24B4A); }
        .doc-row:hover .del-btn { opacity: 1; }
        textarea { resize: none; font-family: var(--font-sans); }
        textarea:focus { outline: none; }
        .partner-chip { cursor: pointer; border: 0.5px solid var(--color-border-secondary); border-radius: 20px; padding: 4px 12px; font-size: 13px; background: none; color: var(--color-text-secondary); transition: all 0.15s; }
        .partner-chip:hover { background: var(--color-background-secondary); color: var(--color-text-primary); }
        .partner-chip.active { background: var(--color-text-primary); color: var(--color-background-primary); border-color: transparent; }
      `}</style>

      {/* Header */}
      <div style={{ background: COLORS.bg, borderBottom: `0.5px solid ${COLORS.border}`, padding: "0 24px" }}>
        <div style={{ maxWidth: 1100, margin: "0 auto", display: "flex", alignItems: "center", justifyContent: "space-between", height: 56 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 28, height: 28, borderRadius: 8, background: "#185FA5", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <rect x="1" y="1" width="5" height="5" rx="1" fill="white" opacity="0.9"/>
                <rect x="8" y="1" width="5" height="5" rx="1" fill="white" opacity="0.6"/>
                <rect x="1" y="8" width="5" height="5" rx="1" fill="white" opacity="0.6"/>
                <rect x="8" y="8" width="5" height="5" rx="1" fill="white" opacity="0.9"/>
              </svg>
            </div>
            <span style={{ fontWeight: 500, fontSize: 15 }}>Partner Knowledge Base</span>
          </div>
          <div style={{ display: "flex", gap: 4 }}>
            <button className={`tab-btn ${activeTab === "chat" ? "active" : ""}`} onClick={() => setActiveTab("chat")}>Chat</button>
            <button className={`tab-btn ${activeTab === "library" ? "active" : ""}`} onClick={() => setActiveTab("library")}>
              Library {docs.length > 0 && <span style={{ fontSize: 11, background: COLORS.bgSecondary, borderRadius: 10, padding: "1px 6px", marginLeft: 4 }}>{docs.length}</span>}
            </button>
          </div>
        </div>
      </div>

      <div style={{ maxWidth: 1100, margin: "0 auto", padding: "24px 24px" }}>

        {/* Partner filter bar */}
        <div style={{ display: "flex", gap: 6, marginBottom: 20, flexWrap: "wrap", alignItems: "center" }}>
          {allPartners.map(p => (
            <button key={p} className={`partner-chip ${selectedPartner === p ? "active" : ""}`} onClick={() => setSelectedPartner(p)}>
              {p}{p !== "All" && docsByPartner[p] > 0 && ` · ${docsByPartner[p]}`}
            </button>
          ))}
          {addingPartner ? (
            <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <input
                autoFocus
                value={newPartnerName}
                onChange={e => setNewPartnerName(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") addPartner(); if (e.key === "Escape") setAddingPartner(false); }}
                placeholder="Partner name"
                style={{ fontSize: 13, padding: "4px 10px", borderRadius: 20, border: `0.5px solid ${COLORS.borderSecondary}`, background: COLORS.bg, color: COLORS.text, width: 140 }}
              />
              <button onClick={addPartner} style={{ fontSize: 13, padding: "4px 12px", borderRadius: 20, border: `0.5px solid ${COLORS.border}`, background: "#185FA5", color: "white", cursor: "pointer" }}>Add</button>
              <button onClick={() => setAddingPartner(false)} style={{ fontSize: 13, padding: "4px 8px", borderRadius: 20, border: `0.5px solid ${COLORS.border}`, background: "none", color: COLORS.textSecondary, cursor: "pointer" }}>✕</button>
            </div>
          ) : (
            <button className="partner-chip" onClick={() => setAddingPartner(true)} style={{ borderStyle: "dashed" }}>+ Add partner</button>
          )}
        </div>

        {activeTab === "chat" && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 300px", gap: 20, alignItems: "start" }}>

            {/* Chat panel */}
            <div style={{ background: COLORS.bg, borderRadius: "var(--border-radius-lg)", border: `0.5px solid ${COLORS.border}`, overflow: "hidden" }}>
              {/* Chat messages */}
              <div style={{ minHeight: 420, maxHeight: 560, overflowY: "auto", padding: "20px 20px 8px" }}>
                {chatHistory.length === 0 && (
                  <div style={{ textAlign: "center", paddingTop: 80 }}>
                    <div style={{ width: 48, height: 48, borderRadius: 12, background: "#E6F1FB", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px" }}>
                      <svg width="22" height="22" viewBox="0 0 22 22" fill="none">
                        <path d="M3 6h16M3 11h10M3 16h7" stroke="#185FA5" strokeWidth="1.5" strokeLinecap="round"/>
                      </svg>
                    </div>
                    <p style={{ color: COLORS.textSecondary, fontSize: 14, margin: 0 }}>
                      {docs.length === 0
                        ? "Upload partner documents to get started, then ask anything about them."
                        : `Ask anything about ${selectedPartner === "All" ? "your partner documents" : `${selectedPartner}'s materials`}.`}
                    </p>
                    {docs.length > 0 && (
                      <div style={{ marginTop: 20, display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
                        {["What pricing tiers are available?", "Summarize key features", "What integrations are supported?"].map(q => (
                          <button key={q} onClick={() => setQuery(q)} style={{
                            fontSize: 13, padding: "6px 14px", borderRadius: 20,
                            border: `0.5px solid ${COLORS.borderSecondary}`, background: COLORS.bgSecondary,
                            color: COLORS.textSecondary, cursor: "pointer",
                          }}>{q}</button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                {chatHistory.map((msg, i) => (
                  <div key={i} style={{ marginBottom: 16, display: "flex", gap: 10, flexDirection: msg.role === "user" ? "row-reverse" : "row" }}>
                    <div style={{
                      width: 28, height: 28, borderRadius: "50%", flexShrink: 0,
                      background: msg.role === "user" ? "#185FA5" : "#E1F5EE",
                      display: "flex", alignItems: "center", justifyContent: "center",
                      fontSize: 11, fontWeight: 500,
                      color: msg.role === "user" ? "white" : "#0F6E56",
                    }}>
                      {msg.role === "user" ? "U" : "AI"}
                    </div>
                    <div style={{
                      maxWidth: "78%",
                      background: msg.role === "user" ? "#185FA5" : COLORS.bgSecondary,
                      color: msg.role === "user" ? "white" : COLORS.text,
                      borderRadius: msg.role === "user" ? "14px 4px 14px 14px" : "4px 14px 14px 14px",
                      padding: "10px 14px", fontSize: 14, lineHeight: 1.6,
                    }}>
                      <div className="msg-content" dangerouslySetInnerHTML={{
                        __html: msg.content
                          .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
                          .replace(/\*(.*?)\*/g, "<em>$1</em>")
                          .replace(/^- (.+)$/gm, "<li>$1</li>")
                          .replace(/(<li>.*<\/li>)/gs, "<ul>$1</ul>")
                          .replace(/\n\n/g, "</p><p>")
                          .replace(/\n/g, "<br/>")
                      }} />
                    </div>
                  </div>
                ))}
                {loading && (
                  <div style={{ display: "flex", gap: 10, marginBottom: 16 }}>
                    <div style={{ width: 28, height: 28, borderRadius: "50%", background: "#E1F5EE", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 500, color: "#0F6E56", flexShrink: 0 }}>AI</div>
                    <div style={{ background: COLORS.bgSecondary, borderRadius: "4px 14px 14px 14px", padding: "12px 16px" }}>
                      <Spinner />
                    </div>
                  </div>
                )}
                <div ref={chatBottomRef} />
              </div>

              {/* Input */}
              <div style={{ borderTop: `0.5px solid ${COLORS.border}`, padding: 16 }}>
                <form onSubmit={handleChat} style={{ display: "flex", gap: 10, alignItems: "flex-end" }}>
                  <textarea
                    ref={textareaRef}
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleChat(e); } }}
                    placeholder={`Ask about ${selectedPartner === "All" ? "your documents" : selectedPartner + "'s materials"}…`}
                    rows={2}
                    style={{
                      flex: 1, fontSize: 14, padding: "10px 14px",
                      border: `0.5px solid ${COLORS.borderSecondary}`,
                      borderRadius: "var(--border-radius-md)",
                      background: COLORS.bg, color: COLORS.text,
                      lineHeight: 1.5,
                    }}
                  />
                  <button
                    type="submit"
                    disabled={loading || !query.trim()}
                    style={{
                      padding: "10px 20px", borderRadius: "var(--border-radius-md)",
                      background: loading || !query.trim() ? COLORS.bgSecondary : "#185FA5",
                      color: loading || !query.trim() ? COLORS.textTertiary : "white",
                      border: "none", cursor: loading || !query.trim() ? "default" : "pointer",
                      fontSize: 14, fontWeight: 500, transition: "all 0.15s",
                    }}
                  >
                    {loading ? <Spinner /> : "Ask"}
                  </button>
                </form>
                {chatHistory.length > 0 && (
                  <button onClick={clearChat} style={{ marginTop: 8, fontSize: 12, color: COLORS.textTertiary, background: "none", border: "none", cursor: "pointer", padding: 0 }}>Clear chat</button>
                )}
              </div>
            </div>

            {/* Sidebar: stats + recent docs */}
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ background: COLORS.bg, border: `0.5px solid ${COLORS.border}`, borderRadius: "var(--border-radius-lg)", padding: "16px 20px" }}>
                <p style={{ fontSize: 12, color: COLORS.textSecondary, margin: "0 0 12px", fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.06em" }}>Knowledge base</p>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                  {[
                    { label: "Documents", value: filteredDocs.length },
                    { label: "Partners", value: partners.filter(p => docsByPartner[p] > 0).length },
                  ].map(stat => (
                    <div key={stat.label} style={{ background: COLORS.bgSecondary, borderRadius: "var(--border-radius-md)", padding: "10px 12px" }}>
                      <p style={{ fontSize: 11, color: COLORS.textSecondary, margin: "0 0 2px" }}>{stat.label}</p>
                      <p style={{ fontSize: 22, fontWeight: 500, margin: 0 }}>{stat.value}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Recent docs */}
              <div style={{ background: COLORS.bg, border: `0.5px solid ${COLORS.border}`, borderRadius: "var(--border-radius-lg)", padding: "16px 20px" }}>
                <p style={{ fontSize: 12, color: COLORS.textSecondary, margin: "0 0 12px", fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                  {selectedPartner === "All" ? "Recent docs" : `${selectedPartner} docs`}
                </p>
                {filteredDocs.length === 0 ? (
                  <p style={{ fontSize: 13, color: COLORS.textTertiary, margin: 0 }}>No documents yet</p>
                ) : (
                  filteredDocs.slice(-4).reverse().map(doc => (
                    <div key={doc.id} style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 10 }}>
                      <FileIcon type={doc.ext} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <p style={{ fontSize: 13, fontWeight: 500, margin: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{doc.name}</p>
                        <p style={{ fontSize: 11, color: COLORS.textSecondary, margin: 0 }}>{doc.partner}</p>
                      </div>
                    </div>
                  ))
                )}
                {filteredDocs.length > 0 && (
                  <button onClick={() => setActiveTab("library")} style={{ fontSize: 13, color: COLORS.infoText, background: "none", border: "none", cursor: "pointer", padding: 0, marginTop: 4 }}>
                    View all →
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === "library" && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 300px", gap: 20, alignItems: "start" }}>

            {/* Documents list */}
            <div style={{ background: COLORS.bg, border: `0.5px solid ${COLORS.border}`, borderRadius: "var(--border-radius-lg)", overflow: "hidden" }}>
              <div style={{ padding: "16px 20px", borderBottom: `0.5px solid ${COLORS.border}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontWeight: 500, fontSize: 14 }}>
                  {filteredDocs.length} document{filteredDocs.length !== 1 ? "s" : ""}
                  {selectedPartner !== "All" && ` · ${selectedPartner}`}
                </span>
              </div>
              {filteredDocs.length === 0 ? (
                <div style={{ padding: 40, textAlign: "center", color: COLORS.textSecondary, fontSize: 14 }}>
                  No documents uploaded yet for {selectedPartner === "All" ? "any partner" : selectedPartner}.
                </div>
              ) : (
                filteredDocs.map(doc => (
                  <div key={doc.id} className="doc-row" style={{ display: "flex", alignItems: "center", gap: 14, padding: "12px 20px", borderBottom: `0.5px solid ${COLORS.border}` }}>
                    <FileIcon type={doc.ext} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontSize: 14, fontWeight: 500, margin: "0 0 2px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{doc.name}</p>
                      <p style={{ fontSize: 12, color: COLORS.textSecondary, margin: 0 }}>
                        {doc.partner} · {(doc.size / 1024).toFixed(0)} KB · {new Date(doc.uploadedAt).toLocaleDateString()}
                      </p>
                    </div>
                    <button className="del-btn" onClick={() => deleteDoc(doc.id)} title="Remove">✕</button>
                  </div>
                ))
              )}
            </div>

            {/* Upload panel */}
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ background: COLORS.bg, border: `0.5px solid ${COLORS.border}`, borderRadius: "var(--border-radius-lg)", padding: 20 }}>
                <p style={{ fontSize: 12, color: COLORS.textSecondary, margin: "0 0 12px", fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.06em" }}>Upload documents</p>

                {/* Partner selector */}
                <div style={{ marginBottom: 12 }}>
                  <label style={{ fontSize: 13, color: COLORS.textSecondary, display: "block", marginBottom: 6 }}>Assign to partner</label>
                  <select
                    value={uploadPartner}
                    onChange={e => setUploadPartner(e.target.value)}
                    style={{ width: "100%", fontSize: 13, padding: "8px 10px", borderRadius: "var(--border-radius-md)", border: `0.5px solid ${COLORS.borderSecondary}`, background: COLORS.bg, color: COLORS.text }}
                  >
                    {partners.map(p => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>

                {/* Drop zone */}
                <div
                  onDragOver={e => { e.preventDefault(); setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={e => { e.preventDefault(); setDragOver(false); handleFiles(e.dataTransfer.files); }}
                  onClick={() => fileInputRef.current?.click()}
                  style={{
                    border: `1.5px dashed ${dragOver ? "#185FA5" : COLORS.borderSecondary}`,
                    borderRadius: "var(--border-radius-md)", padding: "28px 16px",
                    textAlign: "center", cursor: "pointer",
                    background: dragOver ? "#E6F1FB" : COLORS.bgSecondary,
                    transition: "all 0.15s",
                  }}
                >
                  {uploading ? (
                    <div style={{ display: "flex", gap: 8, justifyContent: "center", alignItems: "center", color: COLORS.textSecondary, fontSize: 13 }}>
                      <Spinner /> Processing…
                    </div>
                  ) : (
                    <>
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" style={{ margin: "0 auto 8px", display: "block" }}>
                        <path d="M12 16V8M12 8l-3 3M12 8l3 3" stroke="#185FA5" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                        <rect x="3" y="3" width="18" height="18" rx="4" stroke={COLORS.borderSecondary} strokeWidth="0.5"/>
                      </svg>
                      <p style={{ fontSize: 13, color: COLORS.textSecondary, margin: "0 0 4px" }}>Drop files here or click to browse</p>
                      <p style={{ fontSize: 11, color: COLORS.textTertiary, margin: 0 }}>PDF, PPTX, PNG, JPG</p>
                    </>
                  )}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".pdf,.pptx,.ppt,.png,.jpg,.jpeg,.gif,.webp"
                  style={{ display: "none" }}
                  onChange={e => handleFiles(e.target.files)}
                />
              </div>

              {/* Partner breakdown */}
              {partners.some(p => docsByPartner[p] > 0) && (
                <div style={{ background: COLORS.bg, border: `0.5px solid ${COLORS.border}`, borderRadius: "var(--border-radius-lg)", padding: 20 }}>
                  <p style={{ fontSize: 12, color: COLORS.textSecondary, margin: "0 0 12px", fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.06em" }}>By partner</p>
                  {partners.filter(p => docsByPartner[p] > 0).map(p => (
                    <div key={p} style={{ display: "flex", justifyContent: "space-between", marginBottom: 8, alignItems: "center" }}>
                      <span style={{ fontSize: 13 }}>{p}</span>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <div style={{ width: 60, height: 4, background: COLORS.bgSecondary, borderRadius: 2 }}>
                          <div style={{ width: `${Math.min(100, (docsByPartner[p] / Math.max(...Object.values(docsByPartner))) * 100)}%`, height: "100%", background: "#185FA5", borderRadius: 2 }} />
                        </div>
                        <span style={{ fontSize: 12, color: COLORS.textSecondary, minWidth: 16 }}>{docsByPartner[p]}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
