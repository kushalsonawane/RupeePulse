# RupeePulse 💳⚡

**Automated UPI & Bank SMS Expense Tracker** — A fullstack solution consisting of a React Native (Expo) mobile frontend and an Express & MongoDB backend API.

---

## 📁 Project Structure

```
RupeePulse/
├── backend/    # Express.js REST API with MongoDB & Mongoose
└── mobile/     # React Native Expo Mobile App with SQLite & Navigation
```

---

## 🚀 Features

- **Automated SMS Parsing**: Detects UPI and bank debit/credit transaction messages.
- **Real-time Analytics**: Visual summaries of monthly and category-wise spending.
- **Offline + Online Sync**: Offline-first storage with SQLite syncing to cloud MongoDB backend.
- **Secure Authentication**: JWT-based user authentication.

---

## 🛠️ Tech Stack

- **Mobile**: React Native, Expo, React Navigation, SQLite, Axios
- **Backend**: Node.js, Express.js, MongoDB Atlas, Mongoose, JWT, bcryptjs

---

## 🏁 Getting Started

### 1. Backend Setup
```bash
cd backend
npm install
cp .env.example .env # configure your MongoDB URI and JWT_SECRET
npm run dev
```

### 2. Mobile Setup
```bash
cd mobile
npm install
npm start
```
