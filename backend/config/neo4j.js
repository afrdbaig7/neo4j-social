const neo4j = require('neo4j-driver');

let driver;

const getDriver = () => {
  if (!driver) {
    const uri = process.env.NEO4J_URI || 'bolt://localhost:7687';
    const username = process.env.NEO4J_USERNAME || 'neo4j';
    const password = process.env.NEO4J_PASSWORD || 'password';

    driver = neo4j.driver(
      uri,
      neo4j.auth.basic(username, password),
      {
        maxConnectionLifetime: 3 * 60 * 60 * 1000, // 3 hours
        maxConnectionPoolSize: 50,
        connectionAcquisitionTimeout: 2 * 60 * 1000, // 2 minutes
        disableLosslessIntegers: true,
      }
    );

    driver.onError = (error) => {
      console.error('Neo4j Driver Error:', error);
    };
  }
  return driver;
};

const getSession = (database = 'neo4j') => {
  return getDriver().session({ database });
};

const closeDriver = async () => {
  if (driver) {
    await driver.close();
    driver = null;
  }
};

const verifyConnectivity = async () => {
  try {
    await getDriver().verifyConnectivity();
    console.log('✅ Neo4j connection verified');
    return true;
  } catch (error) {
    console.error('❌ Neo4j connection failed:', error.message);
    return false;
  }
};

const initConstraints = async () => {
  const session = getSession();
  try {
    // Create uniqueness constraints
    await session.run(`
      CREATE CONSTRAINT user_email IF NOT EXISTS
      FOR (u:User) REQUIRE u.email IS UNIQUE
    `);
    await session.run(`
      CREATE CONSTRAINT user_id IF NOT EXISTS
      FOR (u:User) REQUIRE u.id IS UNIQUE
    `);
    await session.run(`
      CREATE CONSTRAINT post_id IF NOT EXISTS
      FOR (p:Post) REQUIRE p.id IS UNIQUE
    `);

    // Create indexes for performance
    await session.run(`
      CREATE INDEX user_name IF NOT EXISTS
      FOR (u:User) ON (u.name)
    `);
    await session.run(`
      CREATE INDEX post_timestamp IF NOT EXISTS
      FOR (p:Post) ON (p.timestamp)
    `);

    console.log('✅ Neo4j constraints and indexes initialized');
  } catch (error) {
    // Constraints might already exist in older Neo4j versions
    console.log('⚠️  Constraint setup (may already exist):', error.message);
  } finally {
    await session.close();
  }
};

module.exports = { getDriver, getSession, closeDriver, verifyConnectivity, initConstraints };
