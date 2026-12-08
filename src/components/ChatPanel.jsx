// Chatbox arahan: taip arahan biasa (cth. "letak 10 kerusi bawah khemah arabic") dan ia terus dilaksanakan pada pelan.
import { useEffect, useRef, useState } from 'react'
import { create } from 'zustand'
import { useStore } from '../store.js'
import { runCommand, EXAMPLES } from '../chat/commands.js'

const HIST_KEY = 'tawaievent.chat.v1'
const load = () => {
  try {
    return JSON.parse(localStorage.getItem(HIST_KEY)) || []
  } catch {
    return []
  }
}

export const useChat = create(() => ({ messages: load(), busy: false, open: true }))
useChat.subscribe((s) => {
  try {
    localStorage.setItem(HIST_KEY, JSON.stringify(s.messages.slice(-60)))
  } catch {
    /* storan tidak tersedia */
  }
})

let seq = 0
const push = (m) => useChat.setState((s) => ({ messages: [...s.messages, { id: `${Date.now()}-${seq++}`, ...m }] }))

export async function send(text) {
  const t = text.trim()
  if (!t || useChat.getState().busy) return
  push({ role: 'user', text: t })
  useChat.setState({ busy: true })
  try {
    const r = await runCommand(t)
    push({ role: 'bot', text: r.text, ok: r.ok, undo: r.ok && /^✓/.test(r.text) })
  } catch (e) {
    push({ role: 'bot', text: 'Ralat: ' + e.message, ok: false })
  } finally {
    useChat.setState({ busy: false })
  }
}

export default function ChatPanel({ onClose, compact }) {
  const messages = useChat((s) => s.messages)
  const busy = useChat((s) => s.busy)
  const [text, setText] = useState('')
  const [hist, setHist] = useState(-1)
  const listRef = useRef()
  const inputRef = useRef()
  const userMsgs = messages.filter((m) => m.role === 'user')

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight
  }, [messages, busy])
  useEffect(() => {
    if (!compact) inputRef.current?.focus()
  }, [compact])

  const submit = (e) => {
    e?.preventDefault()
    if (!text.trim()) return
    send(text)
    setText('')
    setHist(-1)
  }
  const onKey = (e) => {
    if (e.key === 'ArrowUp' && userMsgs.length) {
      e.preventDefault()
      const i = hist < 0 ? userMsgs.length - 1 : Math.max(0, hist - 1)
      setHist(i)
      setText(userMsgs[i].text)
    } else if (e.key === 'ArrowDown' && hist >= 0) {
      e.preventDefault()
      const i = hist + 1
      if (i >= userMsgs.length) {
        setHist(-1)
        setText('')
      } else {
        setHist(i)
        setText(userMsgs[i].text)
      }
    } else if (e.key === 'Escape' && onClose) onClose()
  }

  return (
    <div className={'chat' + (compact ? ' compact' : '')}>
      {onClose && (
        <header className="chat-head">
          <b>💬 Arahan</b>
          <span className="muted">Taip apa yang hendak disusun</span>
          {messages.length > 0 && (
            <button className="link" onClick={() => useChat.setState({ messages: [] })}>
              kosongkan
            </button>
          )}
          <button className="x" onClick={onClose} aria-label="Tutup chat">
            ×
          </button>
        </header>
      )}
      <div className="chat-list" ref={listRef}>
        {!messages.length && (
          <div className="chat-empty">
            <p>Beri arahan dalam Bahasa Melayu dan barang akan terus disusun dalam pelan. Cuba:</p>
            <div className="chips">
              {EXAMPLES.map((ex) => (
                <button key={ex} className="chip" onClick={() => send(ex)}>
                  {ex}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m) => (
          <div key={m.id} className={`msg ${m.role}${m.ok === false ? ' bad' : ''}`}>
            <div className="bubble">{m.text}</div>
            {m.undo && m === messages[messages.length - 1] && (
              <button
                className="link"
                onClick={() => {
                  useStore.getState().undo()
                  push({ role: 'bot', text: '✓ Dibuat asal.', ok: true })
                }}
              >
                Buat asal
              </button>
            )}
          </div>
        ))}
        {busy && (
          <div className="msg bot">
            <div className="bubble">
              <span className="spinner" /> menyusun…
            </div>
          </div>
        )}
      </div>
      <form className="chat-input" onSubmit={submit}>
        <input
          ref={inputRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKey}
          placeholder="cth: letak 10 kerusi bawah khemah arabic"
          enterKeyHint="send"
          autoComplete="off"
          aria-label="Arahan"
        />
        <button className="btn primary" disabled={!text.trim() || busy} type="submit">
          Hantar
        </button>
      </form>
    </div>
  )
}
