const express = require('express');
const { getSession } = require('../config/neo4j');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

// GET /recommendations - graph-based post recommendations
router.get('/recommendations', authMiddleware, async (req, res) => {
  const userId = req.user.id;

  const session = getSession();
  try {
    // Collaborative filtering via graph:
    // Find posts liked by users I follow, that I haven't liked or posted myself
    const result = await session.run(
      `MATCH (me:User {id: $userId})-[:FOLLOWS]->(followed:User)-[:LIKED]->(p:Post)<-[:POSTED]-(author:User)
       WHERE NOT (me)-[:LIKED]->(p)
         AND NOT (me)-[:POSTED]->(p)
       WITH p, author, count(DISTINCT followed) AS sharedLikes
       ORDER BY sharedLikes DESC, p.createdAt DESC
       LIMIT 10
       OPTIONAL MATCH (likers:User)-[:LIKED]->(p)
       OPTIONAL MATCH (me2:User {id: $userId})-[myLike:LIKED]->(p)
       RETURN p,
              author.id AS authorId,
              author.name AS authorName,
              author.avatar AS authorAvatar,
              sharedLikes,
              count(DISTINCT likers) AS likeCount,
              myLike2 IS NOT NULL AS likedByMe`,
      { userId }
    );

    const posts = result.records.map((r) => ({
      ...r.get('p').properties,
      authorId: r.get('authorId'),
      authorName: r.get('authorName'),
      authorAvatar: r.get('authorAvatar'),
      sharedLikes: r.get('sharedLikes'),
      likeCount: r.get('likeCount'),
      likedByMe: false,
      recommendReason: `Liked by ${r.get('sharedLikes')} people you follow`,
    }));

    res.json({ recommendations: posts });
  } catch (error) {
    console.error('Recommendations error:', error);
    res.status(500).json({ error: 'Failed to fetch recommendations' });
  } finally {
    await session.close();
  }
});

// GET /graph-data - returns nodes and edges for visualization
router.get('/graph-data', authMiddleware, async (req, res) => {
  const userId = req.user.id;

  const session = getSession();
  try {
    // Get the user's social graph neighborhood (up to 2 hops)
    const result = await session.run(
      `MATCH (me:User {id: $userId})
       OPTIONAL MATCH (me)-[:FOLLOWS]->(following:User)
       OPTIONAL MATCH (follower:User)-[:FOLLOWS]->(me)
       OPTIONAL MATCH (me)-[:POSTED]->(myPost:Post)
       OPTIONAL MATCH (following)-[:POSTED]->(theirPost:Post)
       OPTIONAL MATCH (me)-[:LIKED]->(likedPost:Post)
       WITH me,
            collect(DISTINCT following) AS followingList,
            collect(DISTINCT follower) AS followerList,
            collect(DISTINCT myPost)[..5] AS myPosts,
            collect(DISTINCT theirPost)[..3] AS theirPosts,
            collect(DISTINCT likedPost)[..3] AS likedPosts
       RETURN me, followingList, followerList, myPosts, theirPosts, likedPosts`,
      { userId }
    );

    if (result.records.length === 0) {
      return res.json({ nodes: [], edges: [] });
    }

    const record = result.records[0];
    const me = record.get('me').properties;
    const followingList = record.get('followingList');
    const followerList = record.get('followerList');
    const myPosts = record.get('myPosts');
    const theirPosts = record.get('theirPosts');
    const likedPosts = record.get('likedPosts');

    const nodes = [];
    const edges = [];
    const nodeIds = new Set();

    const addUser = (user, type = 'user') => {
      if (!nodeIds.has(user.id)) {
        nodeIds.add(user.id);
        nodes.push({
          id: user.id,
          label: user.name,
          type,
          avatar: user.avatar,
          isMe: user.id === userId,
        });
      }
    };

    const addPost = (post, postUserId) => {
      const postNodeId = `post_${post.id}`;
      if (!nodeIds.has(postNodeId)) {
        nodeIds.add(postNodeId);
        nodes.push({
          id: postNodeId,
          label: post.content.substring(0, 30) + (post.content.length > 30 ? '...' : ''),
          type: 'post',
          postId: post.id,
        });
      }
      if (!edges.find((e) => e.source === postUserId && e.target === postNodeId)) {
        edges.push({ source: postUserId, target: postNodeId, type: 'POSTED' });
      }
    };

    // Add me
    addUser({ ...me }, 'self');

    // Add following users and their relationships
    followingList.forEach((u) => {
      const user = u.properties;
      addUser(user, 'following');
      edges.push({ source: userId, target: user.id, type: 'FOLLOWS' });
    });

    // Add followers
    followerList.forEach((u) => {
      const user = u.properties;
      addUser(user, 'follower');
      if (!edges.find((e) => e.source === user.id && e.target === userId)) {
        edges.push({ source: user.id, target: userId, type: 'FOLLOWS' });
      }
    });

    // Add posts
    myPosts.forEach((p) => addPost(p.properties, userId));
    followingList.forEach((u, i) => {
      if (theirPosts[i]) addPost(theirPosts[i].properties, u.properties.id);
    });

    // Add liked post edges
    likedPosts.forEach((p) => {
      const postNodeId = `post_${p.properties.id}`;
      if (nodeIds.has(postNodeId)) {
        edges.push({ source: userId, target: postNodeId, type: 'LIKED' });
      }
    });

    res.json({ nodes, edges });
  } catch (error) {
    console.error('Graph data error:', error);
    res.status(500).json({ error: 'Failed to fetch graph data' });
  } finally {
    await session.close();
  }
});

// GET /stats - graph statistics
router.get('/stats', authMiddleware, async (req, res) => {
  const userId = req.user.id;

  const session = getSession();
  try {
    const result = await session.run(
      `MATCH (me:User {id: $userId})
       OPTIONAL MATCH (me)-[:FOLLOWS]->(following:User)
       OPTIONAL MATCH (follower:User)-[:FOLLOWS]->(me)
       OPTIONAL MATCH (me)-[:POSTED]->(posts:Post)
       OPTIONAL MATCH (me)-[:LIKED]->(liked:Post)
       OPTIONAL MATCH (others:User)-[:LIKED]->(myPosts:Post)<-[:POSTED]-(me)
       RETURN count(DISTINCT following) AS followingCount,
              count(DISTINCT follower) AS followerCount,
              count(DISTINCT posts) AS postCount,
              count(DISTINCT liked) AS likedCount,
              count(DISTINCT others) AS totalLikesReceived`,
      { userId }
    );

    const record = result.records[0];
    res.json({
      followingCount: record.get('followingCount'),
      followerCount: record.get('followerCount'),
      postCount: record.get('postCount'),
      likedCount: record.get('likedCount'),
      totalLikesReceived: record.get('totalLikesReceived'),
    });
  } catch (error) {
    console.error('Stats error:', error);
    res.status(500).json({ error: 'Failed to fetch stats' });
  } finally {
    await session.close();
  }
});

module.exports = router;
