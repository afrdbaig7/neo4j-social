const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const { getSession } = require('../config/neo4j');

const router = express.Router();

// POST /signup
router.post('/signup', async (req, res) => {
  const { name, email, password } = req.body;

  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Name, email, and password are required' });
  }

  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }

  const session = getSession();
  try {
    // Check if email already exists
    const existing = await session.run(
      'MATCH (u:User {email: $email}) RETURN u',
      { email: email.toLowerCase() }
    );

    if (existing.records.length > 0) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    const id = uuidv4();
    const hashedPassword = await bcrypt.hash(password, 12);

    // Create User node in Neo4j
    const result = await session.run(
      `CREATE (u:User {
        id: $id,
        name: $name,
        email: $email,
        password: $password,
        bio: '',
        avatar: $avatar,
        createdAt: datetime()
      }) RETURN u`,
      {
        id,
        name,
        email: email.toLowerCase(),
        password: hashedPassword,
        avatar: `https://api.dicebear.com/7.x/identicon/svg?seed=${id}`,
      }
    );

    const user = result.records[0].get('u').properties;

    const token = jwt.sign(
      { id: user.id, email: user.email, name: user.name },
      process.env.JWT_SECRET || 'fallback_secret',
      { expiresIn: '7d' }
    );

    res.status(201).json({
      message: 'User created successfully',
      token,
      user: { id: user.id, name: user.name, email: user.email, avatar: user.avatar },
    });
  } catch (error) {
    console.error('Signup error:', error);
    res.status(500).json({ error: 'Failed to create account' });
  } finally {
    await session.close();
  }
});

// POST /login
router.post('/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  const session = getSession();
  try {
    const result = await session.run(
      'MATCH (u:User {email: $email}) RETURN u',
      { email: email.toLowerCase() }
    );

    if (result.records.length === 0) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const user = result.records[0].get('u').properties;
    const isValidPassword = await bcrypt.compare(password, user.password);

    if (!isValidPassword) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const token = jwt.sign(
      { id: user.id, email: user.email, name: user.name },
      process.env.JWT_SECRET || 'fallback_secret',
      { expiresIn: '7d' }
    );

    res.json({
      message: 'Login successful',
      token,
      user: { id: user.id, name: user.name, email: user.email, avatar: user.avatar },
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Login failed' });
  } finally {
    await session.close();
  }
});

module.exports = router;
