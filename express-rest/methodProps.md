1. express()
   - Method to create an Express application.
   - Use case: Initializing the Express application.

   ```javascript
   const express = require('express');
   const app = express();
   ```

2. app.get(), app.post(), app.put(), app.delete(), etc.
   - HTTP method routes for handling different types of requests.
   - Use case: Defining routes and their corresponding handlers.

   ```javascript
   app.get('/', (req, res) => {
     res.send('Hello World!');
   });
   ```

3. app.use()
   - Mounts middleware functions at a specified path.
   - Use case: Adding middleware to the request processing pipeline.

   ```javascript
   app.use(express.json()); // for parsing application/json
   app.use('/api', apiRouter); // mounting a router
   ```

4. app.listen()
   - Starts the server and listens on a specified port.
   - Use case: Starting the Express application server.

   ```javascript
   app.listen(3000, () => {
     console.log('Server is running on port 3000');
   });
   ```

5. express.Router()
   - Creates a new router object.
   - Use case: Creating modular, mountable route handlers.

   ```javascript
   const router = express.Router();
   router.get('/users', (req, res) => { /* ... */ });
   ```

6. req.params, req.query, req.body
   - Properties of the request object to access route parameters, query strings, and request body.
   - Use case: Retrieving data sent with the request.

   ```javascript
   app.get('/users/:id', (req, res) => {
     console.log(req.params.id); // Route parameter
     console.log(req.query.sort); // Query string
     console.log(req.body); // Request body (for POST requests)
   });
   ```

7. res.send(), res.json(), res.sendFile()
   - Methods to send responses to the client.
   - Use case: Sending different types of responses (text, JSON, files).

   ```javascript
   res.send('Hello World');
   res.json({ message: 'Success' });
   res.sendFile('/path/to/file.html');
   ```

8. res.status()
   - Sets the HTTP status code for the response.
   - Use case: Specifying custom status codes.

   ```javascript
   res.status(404).send('Not Found');
   ```

9. next()
   - Function to pass control to the next middleware function.
   - Use case: Moving to the next middleware in the request-response cycle.

   ```javascript
   app.use((req, res, next) => {
     console.log('Time:', Date.now());
     next();
   });
   ```

10. express.static()
    - Built-in middleware for serving static files.
    - Use case: Serving static assets like HTML, CSS, images.

    ```javascript
    app.use(express.static('public'));
    ```

11. app.set() and app.get()
    - Methods to set and get application-level variables.
    - Use case: Configuring application settings.

    ```javascript
    app.set('view engine', 'ejs');
    console.log(app.get('view engine')); // 'ejs'
    ```

12. res.render()
    - Renders a view template.
    - Use case: Rendering dynamic HTML using template engines.

    ```javascript
    res.render('index', { title: 'Home' });
    ```
