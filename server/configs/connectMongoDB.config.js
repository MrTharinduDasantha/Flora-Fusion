// ------------------------------------------------------------
// Establishes the connection to MongoDB using Mongoose.
// Logs success / failure and exits the process on a fatal error.
// ------------------------------------------------------------

import mongoose from "mongoose";

const connectMongoDB = async () => {
  try {
    // Connect using the URI defined in the .env file
    const conn = await mongoose.connect(process.env.MONGO_URI);

    console.log(`✅ MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    console.error(`❌ MongoDB connection error: ${error.message}`);
    // Exit the process with failure so the server doesn't run in a broken state
    process.exit(1);
  }
};

export default connectMongoDB;
