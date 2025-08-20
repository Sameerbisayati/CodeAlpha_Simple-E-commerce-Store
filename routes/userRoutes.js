const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Post = require('../models/post');
const path = require("path");

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, "public/uploads/"); 
  },
  filename: (req, file, cb) => {
    cb(null, Date.now() + path.extname(file.originalname));
  }
});

const upload = multer({ storage: storage });

router.post("/upload-profile", upload.single("profileImage"), async (req, res) => {
  try {
    const user = await User.findById(req.session.user._id);
    user.profileImage = "/uploads/" + req.file.filename;
    await user.save();

    req.session.user = user; 
    res.redirect("/home");
  } catch (err) {
    console.error(err);
   res.status(500).send("Error uploading profile picture");
  }
});

function isLoggedIn(req, res, next) {
    if (!req.session.user) return res.redirect('/login');
    next();
}


router.get('/:username', isLoggedIn, async (req, res) => {
  try {
    const profileUser = await User.findOne({ username: req.params.username })
      .populate("followers")
      .populate("following");

    if (!profileUser) return res.redirect('/');

    const posts = await Post.find({ author: profileUser._id }).populate('author');

    const currentUser = await User.findById(req.session.user._id)
      .populate("following");

    req.session.user = currentUser;

    res.render('users/profile', { 
      profileUser, 
      posts, 
      user: currentUser 
    });
  } catch (err) {
    console.error(err);
    res.redirect('/');
  }
});

router.post("/:id/follow", async (req, res) => {
  if (!req.session.user) return res.redirect("/login");

  const currentUser = await User.findById(req.session.user._id);
  const targetUser = await User.findById(req.params.id);

  if (!currentUser.following.includes(targetUser._id)) {
    currentUser.following.push(targetUser._id);
    targetUser.followers.push(currentUser._id);
    await currentUser.save();
    await targetUser.save();
    req.session.user = currentUser; 
  }

  res.redirect("back");
});


router.post("/:id/unfollow", async (req, res) => {
  if (!req.session.user) return res.redirect("/login");

  const currentUser = await User.findById(req.session.user._id);
  const targetUser = await User.findById(req.params.id);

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
});

router.post('/:username/edit', isLoggedIn, async (req, res) => {
    try {
        const { bio } = req.body;
        await User.findOneAndUpdate({ username: req.params.username }, { bio });
        res.redirect(`/users/${req.params.username}`);
    } catch (err) {
        console.error(err);
        res.redirect('/');
    }
});

module.exports = router;