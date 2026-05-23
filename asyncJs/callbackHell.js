// Callback Hell Example - Deeply nested callbacks

function fetchUserData(userId, callback) {
  setTimeout(() => {
    const user = { id: userId, name: "John Doe", email: "john@example.com" };
    callback(null, user);
  }, 1000);
}

function fetchUserPosts(userId, callback) {
  setTimeout(() => {
    const posts = [
      { id: 1, title: "First Post", content: "Hello World" },
      { id: 2, title: "Second Post", content: "Node.js is great" },
    ];
    callback(null, posts);
  }, 1000);
}

function fetchPostComments(postId, callback) {
  setTimeout(() => {
    const comments = [
      { id: 1, text: "Great post!", author: "Alice" },
      { id: 2, text: "Thanks for sharing", author: "Bob" },
    ];
    callback(null, comments);
  }, 1000);
}

// CALLBACK HELL - Deeply nested callbacks
fetchUserData(1, (err, user) => {
  if (err) {
    console.error("Error fetching user:", err);
  } else {
    console.log("User:", user);

    fetchUserPosts(user.id, (err, posts) => {
      if (err) {
        console.error("Error fetching posts:", err);
      } else {
        console.log("Posts:", posts);

        fetchPostComments(posts[0].id, (err, comments) => {
          if (err) {
            console.error("Error fetching comments:", err);
          } else {
            console.log("Comments:", comments);

            // More nested callbacks...
            console.log("All data loaded successfully!");
          }
        });
      }
    });
  }
});
