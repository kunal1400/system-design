import mysql from "mysql2/promise";
import { existsSync } from "node:fs";

const envFile = new URL("./.env", import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(envFile);

const { DB_USER, DB_PASSWORD } = process.env;
if (!DB_USER || DB_PASSWORD === undefined) {
  throw new Error("Set DB_USER and DB_PASSWORD in the environment or .env");
}

// Route writes here. Read here too when the caller needs to see a write immediately.
const database = mysql.createPool({
  user: DB_USER,
  password: DB_PASSWORD,
  database: process.env.DB_NAME || "system_design",
  host: process.env.DB_PRIMARY_HOST || "localhost",
  port: Number(process.env.DB_PRIMARY_PORT || 3306)
});

async function createUserTicketBookingTables() {
  await database.query(`
      CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL
      )
    `);

  // UNIQUE KEY unique_ticket (user_id, ticket_name) is not added here because we want to handle this scnenario using transactions and locks.
  await database.query(`
      CREATE TABLE IF NOT EXISTS tickets (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        ticket_name VARCHAR(255) NOT NULL,
        booking_date DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id)
      )
    `);

  console.log("Tables created successfully");
}

async function populateSameUser() {
  await database.query(`
    INSERT INTO users (name, email) VALUES
    ('Ramesh', 'ramesh@example.com'),
    ('Khilan', 'khilan@example.com'),
    ('Kaushik', 'kaushik@example.com'),
    ('Chaitali', 'chaitali@example.com'),
    ('Hardik', 'hardik@example.com'),
    ('Komal', 'komal@example.com'),
    ('Muffy', 'muffy@example.com')
  `);
}

async function main() {
  try {
    await createUserTicketBookingTables();
    await populateSameUser();
  } catch (error) {
    console.error("Database operation failed:", error);
  } finally {
    await database.end();
  }
}

async function bookSameTicketTableLock() {
  const connection = await database.getConnection();

  try {
    await connection.query("LOCK TABLES users READ, tickets WRITE");

    const [userRows] = await connection.query(
      "SELECT id FROM users WHERE name = ?",
      ["Ramesh"]
    );

    if (userRows.length === 0) {
      throw new Error("User 'Ramesh' not found");
    }

    const userId = userRows[0].id;

    // 3. Check existing booking
    const [ticketRows] = await connection.query(
      "SELECT id FROM tickets WHERE user_id = ? AND ticket_name = ?",
      [userId, "Concert Ticket"]
    );

    if (ticketRows.length > 0) {
      throw new Error("Ticket already booked for this user");
    }

    // 4. Insert booking
    await connection.query(
      "INSERT INTO tickets (user_id, ticket_name) VALUES (?, ?)",
      [userId, "Concert Ticket"]
    );

    console.log("Ticket booked successfully");
  } catch (error) {
    console.error("Booking failed:", error.message);
  } finally {
    // 5. Always release table locks
    try {
      await connection.query("UNLOCK TABLES");
    } finally {
      connection.release();
    }
  }
}

async function bookTicketsForSingleUser(id: number) {
  const connection = await database.getConnection();

  try {
    await connection.beginTransaction();

    // Lock the user row for update to prevent concurrent modifications
    const [userRows] = await connection.query(
      "SELECT id FROM users WHERE id = ? FOR UPDATE",
      [id]
    );

    if (userRows.length === 0) {
      throw new Error("User not found");
    }

    const userId = userRows[0].id;

    // Check existing booking
    const [ticketRows] = await connection.query(
      "SELECT id FROM tickets WHERE user_id = ? AND ticket_name = ?",
      [userId, "Concert Ticket"]
    );

    if (ticketRows.length > 0) {
      throw new Error("Ticket already booked for this user");
    }

    // Insert booking
    await connection.query(
      "INSERT INTO tickets (user_id, ticket_name) VALUES (?, ?)",
      [userId, "Concert Ticket"]
    );

    await connection.commit();
    console.log("Ticket booked successfully");
  } catch (error) {
    await connection.rollback();
    console.error("Booking failed:", error.message);
  } finally {
    connection.release();
  }
}
// Run the main function to set up the database and populate initial data

// main();

// Run the bookSameTicket function twice to simulate concurrent booking attempts
// bookSameTicketTableLock();
// bookSameTicketTableLock();
// bookSameTicketTableLock();

bookTicketsForSingleUser(2);
bookTicketsForSingleUser(2);
bookTicketsForSingleUser(2);

bookTicketsForSingleUser(3);
bookTicketsForSingleUser(3);
bookTicketsForSingleUser(3);

bookTicketsForSingleUser(4);
bookTicketsForSingleUser(4);
bookTicketsForSingleUser(4);
