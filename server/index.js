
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

const rooms = new Map();

const makeCode = () =>
  Math.random().toString(36).slice(2, 7).toUpperCase();

function publicRoom(room) {
  return {
    code: room.code,
    players: room.players.map(player => ({
      id: player.id,
      name: player.name,
      score: player.score
    })),
    status: room.status,
    turn: room.turn,
    questionIndex: room.questionIndex,
    currentQuestion: room.currentQuestion,
    answers: room.answers
  };
}

function emitRoom(room) {
  io.to(room.code).emit("room:update", publicRoom(room));
}

io.on("connection", socket => {

  // Créer une salle
  socket.on("room:create", ({ name }, cb = () => {}) => {
    const cleanName = String(name || "").trim().slice(0, 24);

    if (!cleanName) {
      return cb({ error: "اكتب اسمك أولاً." });
    }

    let code = makeCode();

    while (rooms.has(code)) {
      code = makeCode();
    }

    const room = {
      code,
      players: [
        { id: socket.id, name: cleanName, score: 0 }
      ],
      status: "waiting",
      turn: 0,
      questionIndex: 0,
      currentQuestion: null,
      answers: []
    };

    rooms.set(code, room);
    socket.join(code);

    cb({ code });
    emitRoom(room);
  });

  // Rejoindre une salle
  socket.on("room:join", ({ code, name }, cb = () => {}) => {
    const room = rooms.get(String(code || "").toUpperCase());
    const cleanName = String(name || "").trim().slice(0, 24);

    if (!room) {
      return cb({ error: "رمز الغرفة غير صحيح." });
    }

    if (!cleanName) {
      return cb({ error: "اكتب اسمك أولاً." });
    }

    if (room.players.length >= 2) {
      return cb({ error: "الغرفة مكتملة." });
    }

    if (room.status !== "waiting") {
      return cb({ error: "اللعبة بدأت بالفعل." });
    }

    room.players.push({
      id: socket.id,
      name: cleanName,
      score: 0
    });

    socket.join(room.code);

    cb({ code: room.code });
    emitRoom(room);
  });

  // Démarrer la partie
  socket.on("game:start", ({ code }, cb = () => {}) => {
    const room = rooms.get(code);

    if (!room || room.players.length !== 2) {
      return cb({
        error: "ينبغي انضمام لاعبين قبل البدء."
      });
    }

    if (room.status !== "waiting") {
      return cb({ error: "اللعبة بدأت بالفعل." });
    }

    room.status = "playing";
    room.turn = 0;
    room.questionIndex = 0;
    room.currentQuestion = null;
    room.answers = [];

    emitRoom(room);
    cb({ ok: true });
  });

  // Le joueur dont c'est le tour pose une question
  socket.on("question:submit", ({ code, question }, cb = () => {}) => {
    const room = rooms.get(code);

    if (!room || room.status !== "playing") {
      return cb({ error: "اللعبة غير نشطة." });
    }

    const playerIndex = room.players.findIndex(
      player => player.id === socket.id
    );

    if (playerIndex === -1) {
      return cb({ error: "أنت لست في هذه الغرفة." });
    }

    if (playerIndex !== room.turn) {
      return cb({ error: "ليس دورك لطرح السؤال." });
    }

    if (room.currentQuestion) {
      return cb({ error: "تم إرسال السؤال بالفعل." });
    }

    const value = String(question || "").trim().slice(0, 300);

    if (!value) {
      return cb({ error: "اكتب سؤالك أولاً." });
    }

    room.currentQuestion = {
      text: value,
      questionerId: socket.id,
      questionerName: room.players[playerIndex].name,
      questionIndex: room.questionIndex
    };

    emitRoom(room);
    cb({ ok: true });
  });

  // L'autre joueur répond à la question
  socket.on("answer:submit", ({ code, answer }, cb = () => {}) => {
    const room = rooms.get(code);

    if (!room || room.status !== "playing") {
      return cb({ error: "اللعبة غير نشطة." });
    }

    if (!room.currentQuestion) {
      return cb({ error: "لم يتم طرح سؤال بعد." });
    }

    const playerIndex = room.players.findIndex(
      player => player.id === socket.id
    );

    if (playerIndex === -1) {
      return cb({ error: "أنت لست في هذه الغرفة." });
    }

    if (playerIndex === room.turn) {
      return cb({ error: "انتظر إجابة اللاعب الآخر." });
    }

    const value = String(answer || "").trim().slice(0, 500);

    if (!value) {
      return cb({ error: "اكتب إجابتك أولاً." });
    }

    // Point de participation pour le joueur qui répond
    room.players[playerIndex].score += 1;

    room.answers.push({
      questionIndex: room.questionIndex,
      question: room.currentQuestion.text,
      questionerName: room.currentQuestion.questionerName,
      answererId: socket.id,
      answererName: room.players[playerIndex].name,
      text: value
    });

    // Préparer le tour suivant
    room.currentQuestion = null;
    room.questionIndex += 1;
    room.turn = 1 - room.turn;

    emitRoom(room);
    cb({ ok: true });
  });

  // Terminer la partie
  socket.on("game:end", ({ code }, cb = () => {}) => {
    const room = rooms.get(code);

    if (!room || room.status !== "playing") {
      return cb({ error: "اللعبة غير نشطة." });
    }

    const isPlayer = room.players.some(
      player => player.id === socket.id
    );

    if (!isPlayer) {
      return cb({ error: "أنت لست في هذه الغرفة." });
    }

    room.status = "finished";
    room.currentQuestion = null;

    emitRoom(room);
    cb({ ok: true });
  });

  // Déconnexion d'un joueur
  socket.on("disconnect", () => {
    for (const [code, room] of rooms.entries()) {
      const before = room.players.length;

      room.players = room.players.filter(
        player => player.id !== socket.id
      );

      if (room.players.length !== before) {
        if (room.players.length === 0) {
          rooms.delete(code);
        } else {
          // La salle attend un nouveau deuxième joueur
          room.status = "waiting";
          room.turn = 0;
          room.currentQuestion = null;
          emitRoom(room);
        }
      }
    }
  });
});

// Fichiers du frontend
const clientDist = path.resolve(__dirname, "../client/dist");

app.use(express.static(clientDist));

app.get("*", (req, res) => {
  res.sendFile(path.join(clientDist, "index.html"), err => {
    if (err) {
      res.status(404).send("Build the client first.");
    }
  });
});

server.listen(PORT, () => {
  console.log(`Friend Challenge server running on ${PORT}`);
});
