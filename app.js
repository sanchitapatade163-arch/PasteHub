const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const short = require('short-uuid');
const path = require('path');

const app = express();
const PORT = 5000;

// Middleware
app.use(express.urlencoded({ extended: true }));

// Database setup
const DB_PATH = path.join(__dirname, 'pastes.db');
const db = new sqlite3.Database(DB_PATH);

db.run(`
  CREATE TABLE IF NOT EXISTS pastes (
    id TEXT PRIMARY KEY,
    content TEXT NOT NULL,
    expiration_type TEXT,
    expiration_value INTEGER,
    views_left INTEGER,
    created_at TEXT NOT NULL
  )
`);

// HTML templates
const INDEX_HTML = `
<!DOCTYPE html>
<html>
<head><title>Pastebin Clone</title></head>
<body>
  <h1>Create a Paste</h1>
  <form method="POST" action="/submit">
    <textarea name="content" rows="10" cols="50" placeholder="Enter your text here..."></textarea><br><br>

    <label>Expiration:</label><br>
    <input type="radio" name="exp_type" value="none" checked> No expiration<br>

    <input type="radio" name="exp_type" value="time"> Expire after
    <select name="exp_time">
      <option value="1">1 hour</option>
      <option value="24">1 day</option>
      <option value="168">1 week</option>
    </select><br>

    <input type="radio" name="exp_type" value="views"> Expire after
    <select name="exp_views">
      <option value="1">1 view</option>
      <option value="10">10 views</option>
      <option value="100">100 views</option>
    </select> views<br><br>

    <button type="submit">Create Paste</button>
  </form>
</body>
</html>
`;

const VIEW_HTML = (content, viewsLeft) => `
<!DOCTYPE html>
<html>
<head><title>Paste</title></head>
<body>
  <h1>Paste Content</h1>
  <pre>${content}</pre>
  ${viewsLeft !== null ? `<p>Views remaining: ${viewsLeft}</p>` : ''}
  <a href="/">Create another paste</a>
</body>
</html>
`;

const EXPIRED_HTML = `
<!DOCTYPE html>
<html>
<head><title>Paste Expired</title></head>
<body>
  <h1>Paste not found or expired</h1>
  <a href="/">Create a new paste</a>
</body>
</html>
`;

// Routes
app.get('/', (req, res) => {
  res.send(INDEX_HTML);
});

app.post('/submit', (req, res) => {
  const content = (req.body.content || '').trim();
  if (!content) return res.redirect('/');

  const expType = req.body.exp_type || 'none';
  const pasteId = short.generate().slice(0, 8);
  const createdAt = new Date().toISOString();

  if (expType === 'time') {
    const hours = parseInt(req.body.exp_time);
    db.run(
      `INSERT INTO pastes (id, content, expiration_type, expiration_value, created_at)
       VALUES (?, ?, ?, ?, ?)`,
      [pasteId, content, 'time', hours, createdAt]
    );
  } else if (expType === 'views') {
    const views = parseInt(req.body.exp_views);
    db.run(
      `INSERT INTO pastes (id, content, expiration_type, expiration_value, views_left, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [pasteId, content, 'views', views, views, createdAt]
    );
  } else {
    db.run(
      `INSERT INTO pastes (id, content, created_at)
       VALUES (?, ?, ?)`,
      [pasteId, content, createdAt]
    );
  }

  res.send(`Paste created! Share this link: http://localhost:${PORT}/${pasteId}`);
});

app.get('/:pasteId', (req, res) => {
  const pasteId = req.params.pasteId;

  db.get(
    `SELECT content, expiration_type, expiration_value, views_left, created_at
     FROM pastes WHERE id = ?`,
    [pasteId],
    (err, row) => {
      if (!row) return res.send(EXPIRED_HTML);

      const { content, expiration_type, expiration_value, views_left, created_at } = row;
      const createdAt = new Date(created_at);

      // Expiration checks
      if (expiration_type === 'time') {
        const expiresAt = new Date(createdAt.getTime() + expiration_value * 3600000);
        if (new Date() > expiresAt) {
          return res.send(EXPIRED_HTML);
        }
      }

      if (expiration_type === 'views') {
        if (views_left <= 0) {
          return res.send(EXPIRED_HTML);
        }

        db.run(
          `UPDATE pastes SET views_left = views_left - 1 WHERE id = ?`,
          [pasteId]
        );

        return res.send(VIEW_HTML(content, views_left - 1));
      }

      res.send(VIEW_HTML(content, null));
    }
  );
});

// Start server
app.listen(PORT, () => {
  console.log(`Pastebin app running at http://localhost:${PORT}`);
});
