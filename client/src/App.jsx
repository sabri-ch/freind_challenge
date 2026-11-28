
import React, { useEffect, useMemo, useState } from "react";
import { io } from "socket.io-client";

const socket = io(
  import.meta.env.VITE_SERVER_URL || window.location.origin,
  { autoConnect: true }
);

export default function App() {
  const [name, setName] = useState("");
  const [codeInput, setCodeInput] = useState("");
  const [room, setRoom] = useState(null);
  const [code, setCode] = useState("");
  const [questionText, setQuestionText] = useState("");
  const [answer, setAnswer] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    socket.on("room:update", setRoom);

    socket.on("connect", () => setNotice(""));

    socket.on("disconnect", () =>
      setNotice("انقطع الاتصال. نحاول إعادة الاتصال…")
    );

    return () => {
      socket.off("room:update");
      socket.off("connect");
      socket.off("disconnect");
    };
  }, []);

  const me = useMemo(
    () => room?.players?.findIndex(p => p.id === socket.id) ?? -1,
    [room]
  );

  const isMyTurn = room?.status === "playing" && room.turn === me;

  const currentQuestion = room?.currentQuestion;

  const amQuestioner =
    currentQuestion?.questionerId === socket.id;

  const shareUrl = `${window.location.origin}/?room=${code}`;

  // Créer une salle
  function createRoom() {
    setNotice("");

    socket.emit("room:create", { name }, result => {
      if (result.error) {
        setNotice(result.error);
      } else {
        setCode(result.code);
      }
    });
  }

  // Rejoindre une salle
  function joinRoom() {
    setNotice("");

    socket.emit(
      "room:join",
      { name, code: codeInput },
      result => {
        if (result.error) {
          setNotice(result.error);
        } else {
          setCode(result.code);
        }
      }
    );
  }

  // Démarrer la partie
  function startGame() {
    socket.emit("game:start", { code }, result => {
      if (result.error) setNotice(result.error);
    });
  }

  // Envoyer une question personnalisée
  function submitQuestion(e) {
    e.preventDefault();

    if (!questionText.trim()) return;

    setBusy(true);

    socket.emit(
      "question:submit",
      { code, question: questionText },
      result => {
        setBusy(false);

        if (result.error) {
          setNotice(result.error);
        } else {
          setQuestionText("");
          setNotice("تم إرسال سؤالك بنجاح!");
        }
      }
    );
  }

  // Envoyer une réponse
  function submitAnswer(e) {
    e.preventDefault();

    if (!answer.trim()) return;

    setBusy(true);

    socket.emit("answer:submit", { code, answer }, result => {
      setBusy(false);

      if (result.error) {
        setNotice(result.error);
      } else {
        setAnswer("");
        setNotice("تم إرسال إجابتك بنجاح!");
      }
    });
  }

  // Terminer la partie
  function endGame() {
    const confirmed = window.confirm(
      "هل تريد إنهاء اللعبة؟"
    );

    if (!confirmed) return;

    socket.emit("game:end", { code }, result => {
      if (result.error) setNotice(result.error);
    });
  }

  // Partager le lien
  async function shareRoom() {
    try {
      if (navigator.share) {
        await navigator.share({
          title: "تحدّي الأصدقاء",
          text: "انضمّ إليّ في تحدّي الأصدقاء!",
          url: shareUrl
        });
      } else {
        await navigator.clipboard.writeText(shareUrl);
        setNotice("تم نسخ رابط الدعوة بنجاح!");
      }
    } catch (error) {
      if (error.name !== "AbortError") {
        setNotice("تعذر مشاركة الرابط. حاول نسخه يدوياً.");
      }
    }
  }

  // Lire le code d'invitation depuis l'URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const invite = params.get("room");

    if (invite) {
      setCodeInput(invite.toUpperCase());
    }
  }, []);

  return (
    <main className="page">

      <header className="top">
        <div className="logo">✦</div>

        <div>
          <p className="eyebrow">REAL-TIME FRIEND GAME</p>
          <h1>تحدّي الأصدقاء</h1>
        </div>
      </header>

      {!room ? (
        <section className="panel intro">

          <div className="hero">🎮</div>

          <h2>اللعب أحلى مع صديقك</h2>

          <p className="muted">
            أنشئ غرفة خاصة وشارك الرابط مع صديقك.
            كل لاعب يطرح أسئلته الخاصة على الآخر.
          </p>

          <label>اسمك</label>

          <input
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="اكتب اسم اللاعب"
            maxLength={24}
          />

          <button
            className="primary"
            disabled={!name.trim()}
            onClick={createRoom}
          >
            إنشاء غرفة جديدة
          </button>

          <div className="separator">
            <span>أو انضم إلى غرفة</span>
          </div>

          <input
            value={codeInput}
            onChange={e =>
              setCodeInput(e.target.value.toUpperCase())
            }
            placeholder="رمز الغرفة"
            maxLength={5}
          />

          <button
            className="secondary"
            disabled={!name.trim() || codeInput.trim().length < 4}
            onClick={joinRoom}
          >
            انضمام
          </button>

        </section>
      ) : (
        <section className="panel">

          <div className="room-head">
            <div>
              <p className="muted small">رمز الغرفة</p>
              <strong className="room-code">{code}</strong>
            </div>

            <button className="copy" onClick={shareRoom}>
              مشاركة رابط الدعوة
            </button>
          </div>

          <div className="invite-link">
            <p className="muted small">رابط دعوة صديقك</p>

            <input
              readOnly
              value={shareUrl}
              onClick={e => e.target.select()}
            />

            <button
              className="secondary"
              onClick={() =>
                navigator.clipboard.writeText(shareUrl)
                  .then(() => setNotice("تم نسخ الرابط بنجاح!"))
                  .catch(() =>
                    setNotice("تعذر النسخ، حدد الرابط وانسخه يدوياً.")
                  )
              }
            >
              نسخ الرابط
            </button>
          </div>

          {/* Joueurs et scores */}
          <div className="players">
            {room.players.map((p, i) => (
              <div className="player" key={p.id}>
                <span className="avatar">
                  {i === 0 ? "🟣" : "🔵"}
                </span>

                <div>
                  <b>
                    {p.name}
                    {p.id === socket.id ? " (أنت)" : ""}
                  </b>

                  <small>{p.score} نقطة</small>
                </div>
              </div>
            ))}
          </div>

          {/* Salle en attente */}
          {room.status === "waiting" && (
            <>
              <div className="waiting">
                ⏳ {room.players.length}/2 لاعبين في الغرفة
              </div>

              {room.players.length < 2 ? (
                <p className="muted center">
                  أرسل رابط الدعوة لصديقك وانتظر انضمامه.
                </p>
              ) : (
                <button className="primary" onClick={startGame}>
                  ابدأ اللعبة 🚀
                </button>
              )}
            </>
          )}

          {/* Partie en cours */}
          {room.status === "playing" && (
            <div className="game">

              <div className="progress">
                <span>
                  السؤال رقم {room.questionIndex + 1}
                </span>

                <span>
                  {room.players.length}/2 لاعبين
                </span>
              </div>

              <button
                className="secondary"
                type="button"
                onClick={endGame}
              >
                إنهاء اللعبة
              </button>

              {/* Aucun joueur n'a encore posé de question */}
              {!currentQuestion && (
                <>
                  <div className="turn">
                    {isMyTurn
                      ? "🎯 دورك الآن لطرح سؤال"
                      : `⏳ ننتظر ${room.players[room.turn]?.name || "اللاعب الآخر"} ليطرح سؤالاً`}
                  </div>

                  {isMyTurn ? (
                    <form onSubmit={submitQuestion}>
                      <h2 className="question">
                        اكتب سؤالك لصديقك
                      </h2>

                      <textarea
                        value={questionText}
                        onChange={e => setQuestionText(e.target.value)}
                        placeholder="ما السؤال الذي تريد طرحه؟"
                        maxLength={300}
                      />

                      <button
                        className="primary"
                        disabled={!questionText.trim() || busy}
                      >
                        {busy ? "جارٍ الإرسال…" : "إرسال السؤال"}
                      </button>
                    </form>
                  ) : (
                    <p className="muted center">
                      سيظهر السؤال هنا عندما يرسله صديقك.
                    </p>
                  )}
                </>
              )}

              {/* Un joueur a posé une question */}
              {currentQuestion && (
                <>
                  <div className="turn">
                    {amQuestioner
                      ? "⏳ تم إرسال سؤالك، ننتظر إجابة صديقك"
                      : `🎯 سؤال من ${currentQuestion.questionerName}`}
                  </div>

                  <h2 className="question">
                    {currentQuestion.text}
                  </h2>

                  {!amQuestioner ? (
                    <form onSubmit={submitAnswer}>
                      <textarea
                        value={answer}
                        onChange={e => setAnswer(e.target.value)}
                        placeholder="اكتب إجابتك هنا…"
                        maxLength={500}
                      />

                      <button
                        className="primary"
                        disabled={!answer.trim() || busy}
                      >
                        {busy ? "جارٍ الإرسال…" : "إرسال الإجابة"}
                      </button>
                    </form>
                  ) : (
                    <p className="muted center">
                      بانتظار إجابة اللاعب الآخر…
                    </p>
                  )}
                </>
              )}

              {/* Historique des questions et réponses */}
              {room.answers?.length > 0 && (
                <div className="answers">
                  <h3>الأسئلة السابقة</h3>

                  {room.answers.slice(-5).reverse().map((item, index) => (
                    <div
                      className="answer"
                      key={`${item.questionIndex}-${index}`}
                    >
                      <b>
                        {item.questionerName} سأل:
                      </b>

                      <p>{item.question}</p>

                      <b>
                        إجابة {item.answererName}:
                      </b>

                      <p>{item.text}</p>
                    </div>
                  ))}
                </div>
              )}

            </div>
          )}

          {/* Fin de partie */}
          {room.status === "finished" && (
            <div className="finished">

              <div className="hero">🏆</div>

              <h2>انتهت اللعبة!</h2>

              <p className="muted">
                شكراً على اللعب. هذه نقاطكما النهائية:
              </p>

              {room.players
                .slice()
                .sort((a, b) => b.score - a.score)
                .map(p => (
                  <div className="result" key={p.id}>
                    <b>{p.name}</b>
                    <strong>{p.score} نقطة</strong>
                  </div>
                ))}

              <p className="muted center">
                النقاط للمشاركة، فالهدف هو المتعة والتعارف!
              </p>

            </div>
          )}

        </section>
      )}

      {notice && <div className="notice">{notice}</div>}

      <footer>
        صُممت لتلعبوها معاً ❤️ · يلزم لاعبان في الغرفة
      </footer>

    </main>
  );
}
