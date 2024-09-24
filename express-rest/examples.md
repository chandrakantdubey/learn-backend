1. Basic Express Application Setup:

```javascript
const express = require('express');
const app = express();
const port = 3000;

app.get('/', (req, res) => {
  res.send('Hello World!');
});

app.listen(port, () => {
  console.log(`Example app listening at http://localhost:${port}`);
});
```

2. Middleware:

```javascript
// Custom middleware
const loggerMiddleware = (req, res, next) => {
  console.log(`${new Date().toISOString()}: ${req.method} ${req.url}`);
  next();
};

app.use(loggerMiddleware);

// Built-in middleware
app.use(express.json()); // for parsing application/json
app.use(express.urlencoded({ extended: true })); // for parsing application/x-www-form-urlencoded
```

3. Routing:

```javascript
// Basic route
app.get('/users', (req, res) => {
  res.json([{ id: 1, name: 'John' }, { id: 2, name: 'Jane' }]);
});

// Route with parameters
app.get('/users/:id', (req, res) => {
  const userId = req.params.id;
  res.send(`User ID: ${userId}`);
});

// Route with query parameters
app.get('/search', (req, res) => {
  const query = req.query.q;
  res.send(`Search query: ${query}`);
});

// Different HTTP methods
app.post('/users', (req, res) => {
  // Create a new user
  res.status(201).send('User created');
});

app.put('/users/:id', (req, res) => {
  // Update a user
  res.send('User updated');
});

app.delete('/users/:id', (req, res) => {
  // Delete a user
  res.send('User deleted');
});
```

4. Router Object:

```javascript
const express = require('express');
const router = express.Router();

router.get('/', (req, res) => {
  res.send('Home page');
});

router.get('/about', (req, res) => {
  res.send('About page');
});

app.use('/pages', router);
```

5. Static File Serving:

```javascript
app.use(express.static('public'));
```

6. Template Engine (using EJS):

```javascript
app.set('view engine', 'ejs');

app.get('/greeting', (req, res) => {
  res.render('greeting', { name: 'John' });
});
```

In views/greeting.ejs:
```ejs
<h1>Hello, <%= name %>!</h1>
```

7. Error Handling:

```javascript
app.get('/error', (req, res, next) => {
  const err = new Error('Something went wrong');
  err.status = 500;
  next(err);
});

app.use((err, req, res, next) => {
  res.status(err.status || 500);
  res.json({
    error: {
      message: err.message
    }
  });
});
```

8. Async/Await with Express:

```javascript
app.get('/async-data', async (req, res, next) => {
  try {
    const data = await fetchDataFromDatabase();
    res.json(data);
  } catch (error) {
    next(error);
  }
});
```

9. Request Body Parsing:

```javascript
app.post('/api/data', (req, res) => {
  console.log(req.body); // Parsed JSON data
  res.json({ received: req.body });
});
```

10. Sessions (using express-session):

```javascript
const session = require('express-session');

app.use(session({
  secret: 'your secret key',
  resave: false,
  saveUninitialized: true,
  cookie: { secure: true }
}));

app.get('/set-session', (req, res) => {
  req.session.username = 'john_doe';
  res.send('Session set');
});

app.get('/get-session', (req, res) => {
  res.send(`Username: ${req.session.username}`);
});
```

11. File Upload (using multer):

```javascript
const multer = require('multer');
const upload = multer({ dest: 'uploads/' });

app.post('/upload', upload.single('file'), (req, res) => {
  res.send('File uploaded');
});
```

12. API Versioning:

```javascript
const v1Router = express.Router();
v1Router.get('/users', (req, res) => {
  res.json([{ id: 1, name: 'John' }]);
});

const v2Router = express.Router();
v2Router.get('/users', (req, res) => {
  res.json([{ id: 1, name: 'John', email: 'john@example.com' }]);
});

app.use('/api/v1', v1Router);
app.use('/api/v2', v2Router);
```

13. CORS (Cross-Origin Resource Sharing):

```javascript
const cors = require('cors');

app.use(cors());
```

14. Environment Variables:

```javascript
require('dotenv').config();

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`Server running on port ${port}`);
});
```

These examples cover many of the core concepts and features of Express. Remember, in a real-world application, you'd typically split these into separate files and modules for better organization and maintainability.
