import express from "express";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { Server } from "socket.io";

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });
const PORT = process.env.PORT || 3001;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const questions = [
  { category: "صراحة", text: "ما الصفة التي تقدرها أكثر في الصديق؟" },
  { category: "ماذا لو؟", text: "لو استطعت السفر إلى أي مكان الآن، أين ستذهب؟ ولماذا؟" },
  { category: "ذكاء", text: "ما الشيء الذي كلما أخذت منه كبر؟", answer: "الحفرة" },
  { category: "أنمي", text: "لو عشت في عالم أنمي واحد، أي عالم تختار؟" },
  { category: "ضحك", text: "ما أغرب موقف مضحك حدث لك؟" },
  { category: "تفكير", text: "هل تفضل معرفة الحقيقة دائماً أم أحياناً عدم معرفتها؟ ولماذا؟" },
  { category: "تحدي", text: "اذكر ثلاثة أشياء يمكنك فعلها دون استعمال هاتفك." },
  { category: "صداقة", text: "ما التصرف الصغير الذي يجعلك تشعر أن صديقك يهتم بك؟" },
  { category: "ماذا لو؟", text: "لو ربحت مليوناً، ما أول شيء ستفعله؟" },
  { category: "ذكاء", text: "ما العدد التالي: 2، 4، 8، 16، ؟" , answer: "32" },
  { category: "أنمي", text: "من الشخصية التي تتمنى أن تكون صديقاً لها؟" },
  { category: "صراحة", text: "ما عادة تتمنى تغييرها في نفسك؟" },
  { category: "ضحك", text: "لو أصبحت مشهوراً، بماذا تتوقع أن يعرفك الناس؟" },
  { category: "تفكير", text: "أيهما أهم في رأيك: الموهبة أم الاستمرارية؟" },
  { category: "تحدي", text: "اختر كلمة واحدة تصف شخصيتك واشرح اختيارك." },
  { category: "صداقة", text: "ما أهم شيء يحافظ على الصداقة مع مرور الوقت؟" },
  { category: "ماذا لو؟", text: "لو أمكنك إتقان مهارة فوراً، ماذا تختار؟" },
  { category: "ذكاء", text: "كم شهراً في السنة يحتوي على 28 يوماً؟", answer: "12" },
  { category: "أنمي", text: "هل تفضل امتلاك قوة خارقة أم ذكاءً استراتيجياً؟" },
  { category: "ختام", text: "ما السؤال الذي كنت تتمنى أن يُطرح عليك في هذه اللعبة؟" }
];

const rooms = new Map();
const makeCode = () => Math.random().toString(36).slice(2, 7).toUpperCase();

function publicRoom(room) {
  return {
    code: room.code,
    players: room.players.map(p => ({ id: p.id, name: p.name, score: p.score })),
    status: room.status,
    turn: room.turn,
    questionIndex: room.questionIndex,
    question: room.status === "playing" ? questions[room.questionIndex] : null,
    answers: room.answers,
    totalQuestions: questions.length
  };
}
function emitRoom(room) {
  io.to(room.code).emit("room:update", publicRoom(room));
}

io.on("connection", socket => {
  socket.on("room:create", ({ name }, cb = () => {}) => {
    const cleanName = String(name || "").trim().slice(0, 24);
    if (!cleanName) return cb({ error: "اكتب اسمك أولاً." });
    let code = makeCode();
    while (rooms.has(code)) code = makeCode();
    const room = {
      code, players: [{ id: socket.id, name: cleanName, score: 0 }],
      status: "waiting", turn: 0, questionIndex: 0, answers: []
    };
    rooms.set(code, room);
    socket.join(code);
    cb({ code });
    emitRoom(room);
  });

  socket.on("room:join", ({ code, name }, cb = () => {}) => {
    const room = rooms.get(String(code || "").toUpperCase());
    const cleanName = String(name || "").trim().slice(0, 24);
    if (!room) return cb({ error: "رمز الغرفة غير صحيح." });
    if (!cleanName) return cb({ error: "اكتب اسمك أولاً." });
    if (room.players.length >= 2) return cb({ error: "الغرفة مكتملة." });
    if (room.players.some(p => p.id === socket.id)) return cb({ error: "أنت موجود في الغرفة." });
    room.players.push({ id: socket.id, name: cleanName, score: 0 });
    socket.join(room.code);
    cb({ code: room.code });
    emitRoom(room);
  });

  socket.on("game:start", ({ code }, cb = () => {}) => {
    const room = rooms.get(code);
    if (!room || room.players.length !== 2) return cb({ error: "ينبغي انضمام لاعبين قبل البدء." });
    room.status = "playing";
    room.turn = 0;
    room.questionIndex = 0;
    room.answers = [];
    emitRoom(room);
    cb({ ok: true });
  });

  socket.on("answer:submit", ({ code, answer }, cb = () => {}) => {
    const room = rooms.get(code);
    if (!room || room.status !== "playing") return cb({ error: "اللعبة غير نشطة." });
    const playerIndex = room.players.findIndex(p => p.id === socket.id);
    if (playerIndex < 0) return cb({ error: "أنت لست في هذه الغرفة." });
    if (playerIndex !== room.turn) return cb({ error: "انتظر دورك." });
    if (room.answers.some(a => a.playerId === socket.id && a.questionIndex === room.questionIndex))
      return cb({ error: "تم تسجيل إجابتك بالفعل." });

    const q = questions[room.questionIndex];
    const value = String(answer || "").trim().slice(0, 500);
    if (!value) return cb({ error: "اكتب إجابتك أولاً." });

    // Award participation points; this is a friendly discussion game, not a test.
    room.players[playerIndex].score += 1;
    room.answers.push({
      playerId: socket.id,
      playerName: room.players[playerIndex].name,
      questionIndex: room.questionIndex,
      text: value
    });

    if (room.turn === 0) {
      room.turn = 1;
    } else {
      room.turn = 0;
      room.questionIndex += 1;
      if (room.questionIndex >= questions.length) room.status = "finished";
    }
    emitRoom(room);
    cb({ ok: true });
  });

  socket.on("disconnect", () => {
    for (const [code, room] of rooms.entries()) {
      const before = room.players.length;
      room.players = room.players.filter(p => p.id !== socket.id);
      if (room.players.length !== before) {
        if (room.players.length === 0) rooms.delete(code);
        else emitRoom(room);
      }
    }
  });
});

const clientDist = path.resolve(__dirname, "../client/dist");
app.use(express.static(clientDist));
app.get("*", (req, res) => {
  res.sendFile(path.join(clientDist, "index.html"), err => {
    if (err) res.status(404).send("Build the client first.");
  });
});

server.listen(PORT, () => console.log(`Friend Challenge server running on ${PORT}`));
