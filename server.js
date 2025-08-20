const express = require("express");
const mongoose = require("mongoose");
const path = require("path");
const session = require("express-session");
const bodyParser = require("body-parser");
const multer = require("multer");
const expressLayouts = require("express-ejs-layouts");

const User = require("./models/User");
const Post = require("./models/post");
const Comment = require("./models/comment");

const app = express();

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.use(expressLayouts);
app.set("layout", "layout"); // views/layout.ejs

app.use(express.static(path.join(__dirname, "public")));
app.use("/uploads", express.static(path.join(__dirname, "public/uploads"))); // for uploaded files

app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());
app.use(
  session({
    secret: "yoursecretkey",
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 1000 * 60 * 60 * 24 },
  })
);

app.use((req, res, next) => {
  res.locals.user = req.session.user || null;
  next();
});

mongoose
  .connect("mongodb://127.0.0.1:27017/socialApp", {
    useNewUrlParser: true,
    useUnifiedTopology: true,
  })
  .then(() => console.log("MongoDB Connected"))
  .catch((err) => console.error("MongoDB Connection Error:", err));

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, "public/uploads"),
  filename: (req, file, cb) =>
    cb(null, Date.now() + path.extname(file.originalname)),
});
const upload = multer({ storage });

function requireAuth(req, res, next) {
  if (!req.session.user) return res.redirect("/login");
  next();
}


app.get("/", (req, res) => {
  if (!req.session.user) return res.redirect("/register");
  return res.redirect("/home");
});

app.get("/register", (req, res) => {
  if (req.session.user) return res.redirect("/home");
  res.render("register", { title: "Register" });
});

app.post("/register", async (req, res) => {
  try {
    const { username, email, password } = req.body;
    const exists = await User.findOne({ $or: [{ email }, { username }] });
    if (exists) return res.status(400).send("User already exists");
    const user = new User({ username, email, password });
    await user.save();
    res.redirect("/login");
  } catch (e) {
    console.error("Register Error:", e);
    res.status(500).send("Error registering user");
  }
});

app.get("/login", (req, res) => {
  if (req.session.user) return res.redirect("/home");
  res.render("login", { title: "Login" });
});

app.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body; 
    const user = await User.findOne({
      $or: [{ email }, { username: email }], 
    });
    if (!user) return res.status(400).send("Invalid credentials");
    const ok = await user.matchPassword(password);
    if (!ok) return res.status(400).send("Invalid credentials");
    req.session.user = user;
    res.redirect("/home");
  } catch (e) {
    console.error("Login Error:", e);
    res.status(500).send("Error logging in");
  }
});

app.get("/logout", (req, res) => {
  req.session.destroy(() => res.redirect("/login"));
});

app.get("/home", requireAuth, async (req, res) => {
  try {
    const posts = await Post.find()
      .populate("user", "username profileImage")     
      .populate("comments.user", "username")         
      .sort({ createdAt: -1 });

    const loggedInUser = await User.findById(req.session.user._id)
      .select("username bio profileImage followers following");

    res.render("home", { user: loggedInUser, posts });
  } catch (err) {
    console.error("Home Load Error:", err);
    res.status(500).send("Error loading home");
  }
});


app.get("/posts/new", requireAuth, (req, res) => {
  res.render("posts/new", { title: "Create Post" });
});

app.post("/posts", requireAuth, upload.single("imageFile"), async (req, res) => {
  try {
    const imagePath = req.file
      ? "/uploads/" + req.file.filename
      : (req.body.imageUrl || "").trim();

    const post = new Post({
      content: req.body.content,
      image: imagePath,
      user: req.session.user._id, 
    });

    await post.save();
    res.redirect("/home");
  } catch (e) {
    console.error("Create Post Error:", e);
    res.status(500).send("Error creating post");
  }
});

app.post("/posts/:id/comment", requireAuth, async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);
    post.comments.push({
      user: req.session.user._id, 
      text: req.body.comment,
    });
    await post.save();
    res.redirect("/home");
  } catch (err) {
    console.error("Comment Error:", err);
    res.status(500).send("Error adding comment");
  }
});

app.post("/posts/:id/like", requireAuth, async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);

    if (!post.likes.includes(req.session.user._id)) {
      post.likes.push(req.session.user._id); 
    }

    await post.save();
    res.redirect("/home");
  } catch (e) {
    console.error("Like Error:", e);
    res.status(500).send("Error liking post");
  }
});

app.post("/posts/:id/dislike", requireAuth, async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);

    post.likes = post.likes.filter(
      (id) => id.toString() !== req.session.user._id.toString()
    );

    await post.save();
    res.redirect("/home");
  } catch (e) {
    console.error("Dislike Error:", e);
    res.status(500).send("Error disliking post");
  }
});

app.post("/users/:id/follow", async (req, res) => {
  try {
    if (!req.session.user) {
      return res.redirect("/login");
    }

    const currentUser = await User.findById(req.session.user._id);
    const targetUser = await User.findById(req.params.id);

    if (!targetUser) {
      return res.status(404).send("User not found");
    }

    if (!currentUser.following.includes(targetUser._id)) {
      currentUser.following.push(targetUser._id);
      targetUser.followers.push(currentUser._id);

      await currentUser.save();
      await targetUser.save();
      req.session.user = currentUser;
    }

    res.redirect("back"); 
  } catch (err) {
    console.error(err);
    res.status(500).send("Server error");
  }
});

app.post("/users/:id/unfollow", async (req, res) => {
  try {
    if (!req.session.user) {
      return res.redirect("/login");
    }

    const currentUser = await User.findById(req.session.user._id);
    const targetUser = await User.findById(req.params.id);

    if (!targetUser) {
      return res.status(404).send("User not found");
    }

 
    currentUser.following = currentUser.following.filter(
      (id) => id.toString() !== targetUser._id.toString()
    );
    targetUser.followers = targetUser.followers.filter(
      (id) => id.toString() !== currentUser._id.toString()
    );

    await currentUser.save();
    await targetUser.save();
    req.session.user = currentUser;

    res.redirect("back");
  } catch (err) {
    console.error(err);
    res.status(500).send("Server error");
  }
});

app.get("/users/:id", async (req, res) => {
  const profileUser = await User.findById(req.params.id)
    .populate("followers", "username")
    .populate("following", "username");

  if (!profileUser) {
    return res.status(404).send("User not found");
  }

  res.render("user/profile", { user: req.session.user, profileUser });
});

const PORT = 5000;
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));