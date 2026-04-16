const express = require('express');
const { getSession } = require('../config/neo4j');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

// POST /follow-user
router.post('/follow-user', authMiddleware, async (req, res) => {
  const { targetUserId } = req.body;
  const userId = req.user.id;

  if (!targetUserId) {
    return res.status(400).json({ error: 'Target user ID is required' });
  }

  if (targetUserId === userId) {
    return res.status(400).json({ error: 'Cannot follow yourself' });
  }

  const session = getSession();
  try {
    // Check if already following - toggle follow
    const existing = await session.run(
      `MATCH (u:User {id: $userId})-[r:FOLLOWS]->(t:User {id: $targetUserId})
       RETURN r`,
      { userId, targetUserId }
    );

    let following;
    if (existing.records.length > 0) {
      // Unfollow
      await session.run(
        `MATCH (u:User {id: $userId})-[r:FOLLOWS]->(t:User {id: $targetUserId})
         DELETE r`,
        { userId, targetUserId }
      );
      following = false;
    } else {
      // Follow: create FOLLOWS relationship
      const targetExists = await session.run(
        'MATCH (t:User {id: $targetUserId}) RETURN t',
        { targetUserId }
      );

      if (targetExists.records.length === 0) {
        return res.status(404).json({ error: 'User not found' });
      }

      await session.run(
        `MATCH (u:User {id: $userId}), (t:User {id: $targetUserId})
         CREATE (u)-[:FOLLOWS {since: datetime()}]->(t)`,
        { userId, targetUserId }
      );
      following = true;
    }

    // Get updated follower/following counts
    const countsResult = await session.run(
      `MATCH (t:User {id: $targetUserId})
       OPTIONAL MATCH (followers:User)-[:FOLLOWS]->(t)
       OPTIONAL MATCH (t)-[:FOLLOWS]->(following:User)
       RETURN count(DISTINCT followers) AS followerCount,
              count(DISTINCT following) AS followingCount`,
      { targetUserId }
    );

    const record = countsResult.records[0];

    res.json({
      following,
      targetUserId,
      followerCount: record.get('followerCount'),
      followingCount: record.get('followingCount'),
    });
  } catch (error) {
    console.error('Follow user error:', error);
    res.status(500).json({ error: 'Failed to follow user' });
  } finally {
    await session.close();
  }
});

// GET /profile/:userId
router.get('/profile/:userId?', authMiddleware, async (req, res) => {
  const targetId = req.params.userId || req.user.id;
  const myId = req.user.id;

  const session = getSession();
  try {
    const result = await session.run(
      `MATCH (u:User {id: $targetId})
       OPTIONAL MATCH (followers:User)-[:FOLLOWS]->(u)
       OPTIONAL MATCH (u)-[:FOLLOWS]->(following:User)
       OPTIONAL MATCH (u)-[:POSTED]->(posts:Post)
       OPTIONAL MATCH (me:User {id: $myId})-[myFollow:FOLLOWS]->(u)
       RETURN u,
              count(DISTINCT followers) AS followerCount,
              count(DISTINCT following) AS followingCount,
              count(DISTINCT posts) AS postCount,
              myFollow IS NOT NULL AS isFollowing`,
      { targetId, myId }
    );

    if (result.records.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const record = result.records[0];
    const user = record.get('u').properties;
    delete user.password;

    res.json({
      user: {
        ...user,
        followerCount: record.get('followerCount'),
        followingCount: record.get('followingCount'),
        postCount: record.get('postCount'),
        isFollowing: record.get('isFollowing'),
        isMe: targetId === myId,
      },
    });
  } catch (error) {
    console.error('Profile error:', error);
    res.status(500).json({ error: 'Failed to fetch profile' });
  } finally {
    await session.close();
  }
});

// GET /mutual-followers/:userId - find mutual followers between me and another user
router.get('/mutual-followers/:userId', authMiddleware, async (req, res) => {
  const { userId: targetUserId } = req.params;
  const myId = req.user.id;

  const session = getSession();
  try {
    // Graph query: find users who BOTH follow me AND the target user
    const result = await session.run(
      `MATCH (me:User {id: $myId})<-[:FOLLOWS]-(mutual:User)-[:FOLLOWS]->(target:User {id: $targetUserId})
       RETURN mutual.id AS id,
              mutual.name AS name,
              mutual.avatar AS avatar`,
      { myId, targetUserId }
    );

    const mutuals = result.records.map((r) => ({
      id: r.get('id'),
      name: r.get('name'),
      avatar: r.get('avatar'),
    }));

    res.json({ mutualFollowers: mutuals, count: mutuals.length });
  } catch (error) {
    console.error('Mutual followers error:', error);
    res.status(500).json({ error: 'Failed to fetch mutual followers' });
  } finally {
    await session.close();
  }
});

// GET /suggestions - users to follow (not already following)
router.get('/suggestions', authMiddleware, async (req, res) => {
  const userId = req.user.id;

  const session = getSession();
  try {
    // Find users I don't follow, prioritize friends-of-friends
    const result = await session.run(
      `MATCH (me:User {id: $userId})
       OPTIONAL MATCH (me)-[:FOLLOWS]->(fof:User)-[:FOLLOWS]->(suggested:User)
       WHERE suggested.id <> $userId
         AND NOT (me)-[:FOLLOWS]->(suggested)
       WITH suggested, count(fof) AS mutualCount
       ORDER BY mutualCount DESC
       LIMIT 5
       RETURN suggested.id AS id,
              suggested.name AS name,
              suggested.avatar AS avatar,
              mutualCount
       UNION
       MATCH (me:User {id: $userId})
       MATCH (other:User)
       WHERE other.id <> $userId
         AND NOT (me)-[:FOLLOWS]->(other)
       WITH other
       ORDER BY other.createdAt DESC
       LIMIT 5
       RETURN other.id AS id,
              other.name AS name,
              other.avatar AS avatar,
              0 AS mutualCount`,
      { userId }
    );

    const seen = new Set();
    const suggestions = [];
    for (const r of result.records) {
      const id = r.get('id');
      if (!seen.has(id)) {
        seen.add(id);
        suggestions.push({
          id,
          name: r.get('name'),
          avatar: r.get('avatar'),
          mutualCount: r.get('mutualCount'),
        });
      }
    }

    res.json({ suggestions: suggestions.slice(0, 8) });
  } catch (error) {
    console.error('Suggestions error:', error);
    res.status(500).json({ error: 'Failed to fetch suggestions' });
  } finally {
    await session.close();
  }
});

// GET /all-users - search / list users
router.get('/all-users', authMiddleware, async (req, res) => {
  const userId = req.user.id;
  const query = req.query.q || '';

  const session = getSession();
  try {
    const result = await session.run(
      `MATCH (u:User)
       WHERE u.id <> $userId
         AND (toLower(u.name) CONTAINS toLower($query) OR toLower(u.email) CONTAINS toLower($query) OR $query = '')
       OPTIONAL MATCH (me:User {id: $userId})-[f:FOLLOWS]->(u)
       OPTIONAL MATCH (followers:User)-[:FOLLOWS]->(u)
       RETURN u.id AS id,
              u.name AS name,
              u.avatar AS avatar,
              f IS NOT NULL AS isFollowing,
              count(DISTINCT followers) AS followerCount
       ORDER BY u.name
       LIMIT 20`,
      { userId, query }
    );

    const users = result.records.map((r) => ({
      id: r.get('id'),
      name: r.get('name'),
      avatar: r.get('avatar'),
      isFollowing: r.get('isFollowing'),
      followerCount: r.get('followerCount'),
    }));

    res.json({ users });
  } catch (error) {
    console.error('All users error:', error);
    res.status(500).json({ error: 'Failed to fetch users' });
  } finally {
    await session.close();
  }
});

module.exports = router;
