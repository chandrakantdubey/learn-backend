console.log("before callback");
getUser(1, (user) => {
  console.log("User: ", user);
});
console.log("after callback");

function getUser(id, callback) {
  setTimeout(() => {
    console.log("getUser from db");
    callback({ id: 1, name: "John" });
  }, 1000);
}
