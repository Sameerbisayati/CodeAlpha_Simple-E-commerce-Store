const express = require('express');
const router = express.Router();
const Post = require('../models/post');
const Comment = require('../models/comment');

function isLoggedIn(req, res, next) {
    if (!req.session.user) return res.redirect('/login');
    next();
}

router.post('/', isLoggedIn, async (req, res) => {
    try {
        const { content, image } = req.body;
        await Post.create({
            content,
            image,
            author: req.session.user._id
        });
        res.redirect('/');
    } catch (err) {
        console.error(err);
        res.redirect('/');
    }
});

router.post('/:id/like', isLoggedIn, async (req, res) => {
    try {
        const post = await Post.findById(req.params.id);
        if (!post.likes.includes(req.session.user._id)) {
            post.likes.push(req.session.user._id);
        } else {
            post.likes = post.likes.filter(id => id.toString() !== req.session.user._id.toString());
        }
        await post.save();
        res.redirect('/');
    } catch (err) {
        console.error(err);
        res.redirect('/');
    }
});

router.post('/:id/comment', isLoggedIn, async (req, res) => {
    try {
        const comment = new Comment({
            text: req.body.text,
            author: req.session.user._id,
            post: req.params.id
        });
        await comment.save();

        const post = await Post.findById(req.params.id);
        post.comments.push(comment._id);
        await post.save();

        res.redirect('/');
    } catch (err) {
        console.error(err);
        res.redirect('/');
    }
});

module.exports = router;