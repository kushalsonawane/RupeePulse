package com.rupeepulse.app

import android.content.ContentValues
import android.content.Context
import android.database.Cursor
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import org.json.JSONArray
import org.json.JSONObject

class SmsInboxDbHelper(context: Context) : SQLiteOpenHelper(context, DATABASE_NAME, null, DATABASE_VERSION) {

    companion object {
        const val DATABASE_NAME = "rupeepulse_inbox.db"
        const val DATABASE_VERSION = 1

        const val TABLE_INBOX = "sms_inbox"
        const val COLUMN_ID = "id"
        const val COLUMN_MESSAGE_ID = "message_id"
        const val COLUMN_SENDER = "sender"
        const val COLUMN_BODY = "body"
        const val COLUMN_TIMESTAMP = "timestamp"
        const val COLUMN_SIM_INFO = "sim_info"
        const val COLUMN_STATUS = "status" // pending, processed, ignored, duplicate, review
        const val COLUMN_NOTE = "note"
        const val COLUMN_CREATED_AT = "created_at"

        @Volatile
        private var instance: SmsInboxDbHelper? = null

        fun getInstance(context: Context): SmsInboxDbHelper {
            return instance ?: synchronized(this) {
                instance ?: SmsInboxDbHelper(context.applicationContext).also { instance = it }
            }
        }
    }

    override fun onCreate(db: SQLiteDatabase) {
        val createTable = """
            CREATE TABLE IF NOT EXISTS $TABLE_INBOX (
                $COLUMN_ID INTEGER PRIMARY KEY AUTOINCREMENT,
                $COLUMN_MESSAGE_ID TEXT UNIQUE NOT NULL,
                $COLUMN_SENDER TEXT,
                $COLUMN_BODY TEXT,
                $COLUMN_TIMESTAMP INTEGER,
                $COLUMN_SIM_INFO TEXT,
                $COLUMN_STATUS TEXT DEFAULT 'pending',
                $COLUMN_NOTE TEXT DEFAULT '',
                $COLUMN_CREATED_AT INTEGER DEFAULT (strftime('%s', 'now') * 1000)
            )
        """.trimIndent()
        db.execSQL(createTable)
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_sms_status ON $TABLE_INBOX ($COLUMN_STATUS)")
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_sms_timestamp ON $TABLE_INBOX ($COLUMN_TIMESTAMP)")
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        // Migration strategy for version changes
    }

    @Synchronized
    fun insertSms(
        messageId: String,
        sender: String,
        body: String,
        timestamp: Long,
        simInfo: String
    ): Long {
        val db = writableDatabase
        val values = ContentValues().apply {
            put(COLUMN_MESSAGE_ID, messageId)
            put(COLUMN_SENDER, sender)
            put(COLUMN_BODY, body)
            put(COLUMN_TIMESTAMP, timestamp)
            put(COLUMN_SIM_INFO, simInfo)
            put(COLUMN_STATUS, "pending")
            put(COLUMN_NOTE, "")
            put(COLUMN_CREATED_AT, System.currentTimeMillis())
        }
        return db.insertWithOnConflict(TABLE_INBOX, null, values, SQLiteDatabase.CONFLICT_IGNORE)
    }

    @Synchronized
    fun getPendingMessages(limit: Int = 100): JSONArray {
        val db = readableDatabase
        val result = JSONArray()
        val cursor: Cursor = db.query(
            TABLE_INBOX,
            null,
            "$COLUMN_STATUS = ?",
            arrayOf("pending"),
            null,
            null,
            "$COLUMN_TIMESTAMP ASC",
            limit.toString()
        )

        cursor.use {
            while (it.moveToNext()) {
                val obj = JSONObject().apply {
                    put("id", it.getLong(it.getColumnIndexOrThrow(COLUMN_ID)))
                    put("messageId", it.getString(it.getColumnIndexOrThrow(COLUMN_MESSAGE_ID)))
                    put("sender", it.getString(it.getColumnIndexOrThrow(COLUMN_SENDER)))
                    put("body", it.getString(it.getColumnIndexOrThrow(COLUMN_BODY)))
                    put("timestamp", it.getLong(it.getColumnIndexOrThrow(COLUMN_TIMESTAMP)))
                    put("simInfo", it.getString(it.getColumnIndexOrThrow(COLUMN_SIM_INFO)))
                    put("status", it.getString(it.getColumnIndexOrThrow(COLUMN_STATUS)))
                }
                result.put(obj)
            }
        }
        return result
    }

    @Synchronized
    fun updateStatus(messageId: String, status: String, note: String = ""): Int {
        val db = writableDatabase
        val values = ContentValues().apply {
            put(COLUMN_STATUS, status)
            if (note.isNotEmpty()) {
                put(COLUMN_NOTE, note)
            }
        }
        return db.update(TABLE_INBOX, values, "$COLUMN_MESSAGE_ID = ?", arrayOf(messageId))
    }

    @Synchronized
    fun getInboxStats(): JSONObject {
        val db = readableDatabase
        val stats = JSONObject().apply {
            put("totalReceived", 0)
            put("pending", 0)
            put("processed", 0)
            put("ignored", 0)
            put("duplicate", 0)
            put("review", 0)
            put("lastReceivedTimestamp", 0L)
        }

        // Count per status
        val cursor = db.rawQuery(
            "SELECT $COLUMN_STATUS, COUNT(*) as count FROM $TABLE_INBOX GROUP BY $COLUMN_STATUS",
            null
        )
        var total = 0
        cursor.use {
            while (it.moveToNext()) {
                val status = it.getString(0) ?: "unknown"
                val count = it.getInt(1)
                total += count
                if (stats.has(status)) {
                    stats.put(status, count)
                }
            }
        }
        stats.put("totalReceived", total)

        // Last received timestamp
        val lastCursor = db.rawQuery(
            "SELECT MAX($COLUMN_TIMESTAMP) FROM $TABLE_INBOX",
            null
        )
        lastCursor.use {
            if (it.moveToFirst() && !it.isNull(0)) {
                stats.put("lastReceivedTimestamp", it.getLong(0))
            }
        }

        return stats
    }
}
