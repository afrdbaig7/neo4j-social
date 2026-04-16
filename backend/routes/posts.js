const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getSession } = require('../config/neo4j');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

// POST /create-post
router.post('/create-post', authMiddleware, async (req, res) => {
  const { content } = req.body;
  const userId = req.user.id;

  if (!content || content.trim().length === 0) {
    return res.status(400).json({ error: 'Post content is required' });
  }

  if (content.length > 500) {
    return res.status(400).json({ error: 'Post content must be under 500 characters' });
  }

  const session = getSession();
  try {
    const postId = uuidv4();

    // Create Post node and POSTED relationship in one Cypher query
    const result = await session.run(
      `MATCH (u:User {id: $userId})
       CREATE (p:Post {
         id: $postId,
         content: $content,
         timestamp: datetime(),
         createdAt: timestamp()
       })
       CREATE (u)-[:POSTED]->(p)
       RETURN p, u.name AS authorName, u.id AS authorId, u.avatar AS authorAvatar`,
      { userId, postId, content: content.trim() }
    );

    const record = result.records[0];
    const post = record.get('p').properties;

    res.status(201).json({
      message: 'Post created',
      post: {
        ...post,
        authorName: record.get('authorName'),
        authorId: record.get('authorId'),
        authorAvatar: record.get('authorAvatar'),
        likeCount: 0,
        likedByMe: false,
      },
    });
  } catch (error) {
    console.error('Create post error:', error);
    res.status(500).json({ error: 'Failed to create post' });
  } finally {
    await session.close();
  }
});

// POST /like-post
router.post('/like-post', authMiddleware, async (req, res) => {
  const { postId } = req.body;
  const userId = req.user.id;

  if (!postId) {
    return res.status(400).json({ error: 'Post ID is required' });
  }

  const session = getSession();
  try {
    // Check if already liked - toggle like
    const existing = await session.run(
      `MATCH (u:User {id: $userId})-[r:LIKED]->(p:Post {id: $postId})
       RETURN r`,
      { userId, postId }
    );

    let liked;
    if (existing.records.length > 0) {
      // Unlike: remove LIKED relationship
      await session.run(
        `MATCH (u:User {id: $userId})-[r:LIKED]->(p:Post {id: $postId})
         DELETE r`,
        { userId, postId }
      );
      liked = false;
    } else {
      // Like: create LIKED relationship
      await session.run(
        `MATCH (u:User {id: $userId}), (p:Post {id: $postId})
         CREATE (u)-[:LIKED {timestamp: datetime()}]->(p)`,
        { userId, postId }
      );
      liked = true;
    }

    // Get updated like count using graph traversal
    const countResult = await session.run(
      `MATCH (p:Post {id: $postId})
       OPTIONAL MATCH (likers:User)-[:LIKED]->(p)
       RETURN count(likers) AS likeCount`,
      { postId }
    );

    const likeCount = countResult.records[0].get('likeCount');

    res.json({ liked, likeCount, postId });
  } catch (error) {
    console.error('Like post error:', error);
    res.status(500).json({ error: 'Failed to like post' });
  } finally {
    await session.close();
  }
});

// GET /feed - posts from followed users with pagination
router.get('/feed', authMiddleware, async (req, res) => {
  const userId = req.user.id;
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const skip = (page - 1) * limit;

  const session = getSession();
  try {
    // Graph traversal: User -> FOLLOWS -> User -> POSTED -> Post
    const result = await session.run(
      `MATCH (me:User {id: $userId})-[:FOLLOWS]->(followed:User)-[:POSTED]->(p:Post)
       OPTIONAL MATCH (likers:User)-[:LIKED]->(p)
       OPTIONAL MATCH (me)-[myLike:LIKED]->(p)
       WITH p, followed, count(DISTINCT likers) AS likeCount, myLike
       ORDER BY p.createdAt DESC
       SKIP $skip
       LIMIT $limit
       RETURN p,
              followed.id AS authorId,
              followed.name AS authorName,
              followed.avatar AS authorAvatar,
              likeCount,
              myLike IS NOT NULL AS likedByMe`,
      { userId, skip, limit }
    );

    const posts = result.records.map((record) => ({
      ...record.get('p').properties,
      authorId: record.get('authorId'),
      authorName: record.get('authorName'),
      authorAvatar: record.get('authorAvatar'),
      likeCount: record.get('likeCount'),
      likedByMe: record.get('likedByMe'),
    }));

    // Get total count for pagination
    const countResult = await session.run(
      `MATCH (me:User {id: $userId})-[:FOLLOWS]->(followed:User)-[:POSTED]->(p:Post)
       RETURN count(p) AS total`,
      { userId }
    );

    const total = countResult.records[0].get('total');

    res.json({
      posts,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasNext: page * limit < total,
        hasPrev: page > 1,
      },
    });
  } catch (error) {
    console.error('Feed error:', error);
    res.status(500).json({ error: 'Failed to fetch feed' });
  } finally {
    await session.close();
  }
});

// GET /my-posts - current user's own posts
router.get('/my-posts', authMiddleware, async (req, res) => {
  const userId = req.user.id;
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const skip = (page - 1) * limit;

  const session = getSession();
  try {
    const result = await session.run(
      `MATCH (u:User {id: $userId})-[:POSTED]->(p:Post)
       OPTIONAL MATCH (likers:User)-[:LIKED]->(p)
       OPTIONAL MATCH (u)-[myLike:LIKED]->(p)
       WITH p, u, count(DISTINCT likers) AS likeCount, myLike
       ORDER BY p.createdAt DESC
       SKIP $skip LIMIT $limit
       RETURN p,
              u.id AS authorId,
              u.name AS authorName,
              u.avatar AS authorAvatar,
              likeCount,
              myLike IS NOT NULL AS likedByMe`,
      { userId, skip, limit }
    );

    const posts = result.records.map((record) => ({
      ...record.get('p').properties,
      authorId: record.get('authorId'),
      authorName: record.get('authorName'),
      authorAvatar: record.get('authorAvatar'),
      likeCount: record.get('likeCount'),
      likedByMe: record.get('likedByMe'),
    }));

    res.json({ posts });
  } catch (error) {
    console.error('My posts error:', error);
    res.status(500).json({ error: 'Failed to fetch posts' });
  } finally {
    await session.close();
  }
});

// GET /liked-posts - posts liked by a user (graph query)
router.get('/liked-posts/:targetUserId?', authMiddleware, async (req, res) => {
  const userId = req.params.targetUserId || req.user.id;

  const session = getSession();
  try {
    // Graph query: User -[:LIKED]-> Post <-[:POSTED]- Author
    const result = await session.run(
      `MATCH (u:User {id: $userId})-[:LIKED]->(p:Post)<-[:POSTED]-(author:User)
       OPTIONAL MATCH (likers:User)-[:LIKED]->(p)
       OPTIONAL MATCH (me:User {id: $myId})-[myLike:LIKED]->(p)
       WITH p, author, count(DISTINCT likers) AS likeCount, myLike
       ORDER BY p.createdAt DESC
       RETURN p,
              author.id AS authorId,
              author.name AS authorName,
              author.avatar AS authorAvatar,
              likeCount,
              myLike IS NOT NULL AS likedByMe`,
      { userId, myId: req.user.id }
    );

    const posts = result.records.map((record) => ({
      ...record.get('p').properties,
      authorId: record.get('authorId'),
      authorName: record.get('authorName'),
      authorAvatar: record.get('authorAvatar'),
      likeCount: record.get('likeCount'),
      likedByMe: record.get('likedByMe'),
    }));

    res.json({ posts });
  } catch (error) {
    console.error('Liked posts error:', error);
    res.status(500).json({ error: 'Failed to fetch liked posts' });
  } finally {
    await session.close();
  }
});

module.exports = router;
