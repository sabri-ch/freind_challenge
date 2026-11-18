import React, { useEffect, useMemo, useState } from "react";
import { io } from "socket.io-client";

const socket = io(import.meta.env.VITE_SERVER_URL || window.location.origin, { autoConnect: true });

export default function App() {
  const [name, setName] = useState("");
  const [codeInput, setCodeInput] = useState("");
  const [room, setRoom] = useState(null);
  const [code, setCode] = useState("");
  const [answer, setAnswer] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    socket.on("room:update", setRoom);
    socket.on("connect", () => setNotice(""));
    socket.on("disconnect", () => setNotice("انقطع الاتصال. نحاول إعادة الاتصال…"));
    return () => {
      socket.off("room:update");
      socket.off("connect");
      socket.off("disconnect");
    };
  }, []);

  const me = useMemo(() => room?.players?.findIndex(p => p.id === socket.id) ?? -1, [room]);
  const isMyTurn = room?.status === "playing" && room.turn === me;
  const hasAnswered = room?.answers?.some(a => a.playerId === socket.id && a.questionIndex === room.questionIndex);

  function createRoom() {
    setNotice("");
    socket.emit("room:create", { name }, result => {
      if (result.error) setNotice(result.error);
      else setCode(result.code);
    });
  }
  function joinRoom() {
    setNotice("");
    socket.emit("room:join", { name, code: codeInput }, result => {
      if (result.error) setNotice(result.error);
      else setCode(result.code);
    });
  }
  function startGame() {
    socket.emit("game:start", { code }, result => result.error && setNotice(result.error));
  }
  function submitAnswer(e) {
    e.preventDefault();
    if (!answer.trim()) return;
    setBusy(true);
    socket.emit("answer:submit", { code, answer }, result => {
      setBusy(false);
      if (result.error) setNotice(result.error);
      else { setAnswer(""); setNotice("تم إرسال إجابتك بنجاح!"); }
    });
  }

  const shareUrl = `${window.location.origin}/?room=${code}`;
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const invite = params.get("room");
    if (invite) setCodeInput(invite.toUpperCase());
  }, []);

  return <main className="page">
    <header className="top">
      <div className="logo">✦</div>
      <div><p className="eyebrow">REAL-TIME FRIEND GAME</p><h1>تحدّي الأصدقاء</h1></div>
    </header>

    {!room ? <section className="panel intro">
      <div className="hero">🎮</div>
      <h2>اللعب أحلى مع صديقك</h2>
      <p className="muted">أنشئ غرفة خاصة وشارك الرابط أو الرمز مع صديقك. الإجابات والنقاط تتحدث مباشرة.</p>
      <label>اسمك</label>
      <input value={name} onChange={e => setName(e.target.value)} placeholder="اكتب اسم اللاعب" maxLength={24}/>
      <button className="primary" disabled={!name.trim()} onClick={createRoom}>إنشاء غرفة جديدة</button>
      <div className="separator"><span>أو انضم إلى غرفة</span></div>
      <input value={codeInput} onChange={e => setCodeInput(e.target.value.toUpperCase())} placeholder="رمز الغرفة" maxLength={5}/>
      <button className="secondary" disabled={!name.trim() || codeInput.trim().length < 4} onClick={joinRoom}>انضمام</button>
    </section> : <section className="panel">
      <div className="room-head">
        <div><p className="muted small">رمز الغرفة</p><strong className="room-code">{code}</strong></div>
        <button className="copy" onClick={() => navigator.clipboard.writeText(shareUrl)}>نسخ رابط الدعوة</button>
      </div>
      <div className="players">
        {room.players.map((p, i) => <div className="player" key={p.id}>
          <span className="avatar">{i === 0 ? "🟣" : "🔵"}</span>
          <div><b>{p.name}{p.id === socket.id ? " (أنت)" : ""}</b><small>{p.score} نقطة</small></div>
        </div>)}
      </div>
      {room.status === "waiting" && <>
        <div className="waiting">⏳ {room.players.length}/2 لاعبين في الغرفة</div>
        {room.players.length < 2 ? <p className="muted center">أرسل رابط الدعوة لصديقك وانتظر انضمامه.</p> :
          <button className="primary" onClick={startGame}>ابدأ اللعبة 🚀</button>}
      </>}
      {room.status === "playing" && <div className="game">
        <div className="progress"><span>السؤال {room.questionIndex + 1} من {room.totalQuestions}</span><span>{room.question?.category}</span></div>
        <div className="turn">{isMyTurn ? "🎯 دورك الآن" : `⏳ ننتظر إجابة ${room.players[room.turn]?.name || "اللاعب الآخر"}`}</div>
        <h2 className="question">{room.question?.text}</h2>
        {isMyTurn && !hasAnswered ? <form onSubmit={submitAnswer}>
          <textarea value={answer} onChange={e => setAnswer(e.target.value)} placeholder="اكتب إجابتك هنا…" maxLength={500}/>
          <button className="primary" disabled={!answer.trim() || busy}>{busy ? "جارٍ الإرسال…" : "إرسال الإجابة"}</button>
        </form> : <p className="muted center">{hasAnswered ? "وصلت إجابتك. بانتظار اللاعب الآخر…" : "ستظهر لك فرصة الإجابة عندما يأتي دورك."}</p>}
        <div className="answers">
          {room.answers.filter(a => a.questionIndex === room.questionIndex).map(a => <div className="answer" key={a.playerId}><b>{a.playerName}</b><p>{a.text}</p></div>)}
        </div>
      </div>}
      {room.status === "finished" && <div className="finished">
        <div className="hero">🏆</div><h2>انتهت اللعبة!</h2>
        <p className="muted">شكراً على اللعب. هذه نقاطكما النهائية:</p>
        {room.players.slice().sort((a,b) => b.score-a.score).map(p => <div className="result" key={p.id}><b>{p.name}</b><strong>{p.score} نقطة</strong></div>)}
        <p className="muted center">النقاط هنا للمشاركة، فالهدف هو المتعة والتعارف!</p>
      </div>}
    </section>}

    {notice && <div className="notice">{notice}</div>}
    <footer>صُممت لتلعبوها معاً ❤️ · يلزم لاعبان في الغرفة</footer>
  </main>;
}
