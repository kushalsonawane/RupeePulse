package com.rupeepulse.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony
import android.telephony.SmsMessage
import android.util.Log

class SmsBroadcastReceiver : BroadcastReceiver() {

    companion object {
        private const val TAG = "SmsBroadcastReceiver"
        const val PREFS_NAME = "RupeePulsePrefs"
        const val KEY_AUTO_PROCESS = "auto_process_enabled"
    }

    override fun onReceive(context: Context?, intent: Intent?) {
        if (context == null || intent == null) return

        val action = intent.action
        if (action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION &&
            action != "android.provider.Telephony.SMS_RECEIVED"
        ) {
            return
        }

        // 1. Check if user enabled automatic detection
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val autoProcessEnabled = prefs.getBoolean(KEY_AUTO_PROCESS, true)
        if (!autoProcessEnabled) {
            Log.d(TAG, "Automatic SMS processing is disabled by user setting. Ignoring incoming SMS.")
            return
        }

        try {
            // 2. Read single-part and multipart SMS messages
            val messages: Array<SmsMessage>? = Telephony.Sms.Intents.getMessagesFromIntent(intent)
            if (messages.isNullOrEmpty()) {
                Log.w(TAG, "No SMS messages found in intent.")
                return
            }

            val firstMsg = messages[0]
            val sender = firstMsg.displayOriginatingAddress ?: firstMsg.originatingAddress ?: "Unknown"
            val timestamp = firstMsg.timestampMillis

            // Reconstruct full message body from parts
            val bodyBuilder = StringBuilder()
            for (msg in messages) {
                val part = msg.displayMessageBody ?: msg.messageBody ?: ""
                bodyBuilder.append(part)
            }
            val fullBody = bodyBuilder.toString()

            // Capture SIM info if available
            val subId = intent.getIntExtra("subscription", -1)
            val slotIndex = intent.getIntExtra("android.telephony.extra.SLOT_INDEX", -1)
            val simInfo = "sub:$subId,slot:$slotIndex"

            val messageId = "sms_${timestamp}_${sender.hashCode()}_${fullBody.hashCode()}"

            // 3. Persist immediately into durable native local storage
            val dbHelper = SmsInboxDbHelper.getInstance(context)
            val insertedRow = dbHelper.insertSms(
                messageId = messageId,
                sender = sender,
                body = fullBody,
                timestamp = timestamp,
                simInfo = simInfo
            )

            Log.i(TAG, "SMS stored into durable inbox. ID: $messageId, row: $insertedRow")

            // 4. Notify React Native if currently active
            SmsReceiverModule.notifySmsReceived(
                messageId = messageId,
                sender = sender,
                body = fullBody,
                timestamp = timestamp,
                simInfo = simInfo
            )

        } catch (e: Exception) {
            Log.e(TAG, "Error handling incoming SMS", e)
        }
    }
}
