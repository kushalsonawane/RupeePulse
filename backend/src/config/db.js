const mongoose = require("mongoose");

let isConnected = false;

const DEFAULT_MONGO_URI =
  "mongodb://kushalwashere_db_user:EQ0L8BbMIiGEfhBF@ac-ucxhq44-shard-00-00.oqky6wr.mongodb.net:27017,ac-ucxhq44-shard-00-01.oqky6wr.mongodb.net:27017,ac-ucxhq44-shard-00-02.oqky6wr.mongodb.net:27017/rupeepulse?ssl=true&authSource=admin&replicaSet=atlas-q8unpo-shard-0";

const connectDB = async () => {
  if (isConnected && mongoose.connection.readyState === 1) {
    return;
  }

  const primaryUri = process.env.MONGO_URI || DEFAULT_MONGO_URI;

  try {
    const conn = await mongoose.connect(primaryUri, {
      serverSelectionTimeoutMS: 8000,
    });
    isConnected = !!conn.connections[0].readyState;
    console.log(`✅ MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    console.error(`❌ Primary MONGO_URI failed: ${error.message}. Retrying with default...`);
    try {
      const conn = await mongoose.connect(DEFAULT_MONGO_URI, {
        serverSelectionTimeoutMS: 8000,
      });
      isConnected = !!conn.connections[0].readyState;
      console.log(`✅ MongoDB Connected via Default URI: ${conn.connection.host}`);
    } catch (err2) {
      console.error(`❌ Default MONGO_URI also failed: ${err2.message}`);
      isConnected = false;
      throw err2;
    }
  }
};

module.exports = connectDB;
