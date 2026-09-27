package com.rupeepulse.app

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.Settings
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.*
import com.facebook.react.modules.core.DeviceEventManagerModule
import org.json.JSONArray
import org.json.JSONObject

class SmsReceiverModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    companion object {
        const val MODULE_NAME = "SmsReceiverModule"
        const val EVENT_SMS_RECEIVED = "onSmsReceived"
        private var instance: SmsReceiverModule? = null

        fun notifySmsReceived(
            messageId: String,
            sender: String,
            body: String,
            timestamp: Long,
            simInfo: String
        ) {
            val module = instance ?: return
            val context = module.reactContext
            if (context.hasActiveReactInstance()) {
                val params = Arguments.createMap().apply {
                    putString("messageId", messageId)
                    putString("sender", sender)
                    putString("body", body)
                    putDouble("timestamp", timestamp.toDouble())
                    putString("simInfo", simInfo)
                }
                context
                    .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                    .emit(EVENT_SMS_RECEIVED, params)
            }
        }
    }

    init {
        instance = this
    }

    override fun getName(): String = MODULE_NAME

    @ReactMethod
    fun getPendingMessages(promise: Promise) {
        try {
            val dbHelper = SmsInboxDbHelper.getInstance(reactContext)
            val jsonArray = dbHelper.getPendingMessages()
            val writableArray = Arguments.createArray()

            for (i in 0 until jsonArray.length()) {
                val obj = jsonArray.getJSONObject(i)
                val map = Arguments.createMap().apply {
                    putDouble("id", obj.optLong("id").toDouble())
                    putString("messageId", obj.optString("messageId"))
                    putString("sender", obj.optString("sender"))
                    putString("body", obj.optString("body"))
                    putDouble("timestamp", obj.optLong("timestamp").toDouble())
                    putString("simInfo", obj.optString("simInfo"))
                    putString("status", obj.optString("status"))
                }
                writableArray.pushMap(map)
            }

            promise.resolve(writableArray)
        } catch (e: Exception) {
            promise.reject("ERR_INBOX_READ", e.message, e)
        }
    }

    @ReactMethod
    fun markMessageStatus(messageId: String, status: String, note: String, promise: Promise) {
        try {
            val dbHelper = SmsInboxDbHelper.getInstance(reactContext)
            val rows = dbHelper.updateStatus(messageId, status, note)
            promise.resolve(rows > 0)
        } catch (e: Exception) {
            promise.reject("ERR_INBOX_UPDATE", e.message, e)
        }
    }

    @ReactMethod
    fun getHealthStatus(promise: Promise) {
        try {
            val dbHelper = SmsInboxDbHelper.getInstance(reactContext)
            val stats = dbHelper.getInboxStats()

            val prefs = reactContext.getSharedPreferences(
                SmsBroadcastReceiver.PREFS_NAME,
                Context.MODE_PRIVATE
            )
            val autoProcessEnabled = prefs.getBoolean(SmsBroadcastReceiver.KEY_AUTO_PROCESS, true)

            val receiveSmsPermission = ContextCompat.checkSelfPermission(
                reactContext,
                Manifest.permission.RECEIVE_SMS
            ) == PackageManager.PERMISSION_GRANTED

            val readSmsPermission = ContextCompat.checkSelfPermission(
                reactContext,
                Manifest.permission.READ_SMS
            ) == PackageManager.PERMISSION_GRANTED

            val result = Arguments.createMap().apply {
                putBoolean("isReceiverRegistered", true)
                putBoolean("autoProcessEnabled", autoProcessEnabled)
                putBoolean("receiveSmsPermission", receiveSmsPermission)
                putBoolean("readSmsPermission", readSmsPermission)
                putBoolean("permissionsGranted", receiveSmsPermission && readSmsPermission)
                putInt("totalReceived", stats.optInt("totalReceived", 0))
                putInt("pending", stats.optInt("pending", 0))
                putInt("processed", stats.optInt("processed", 0))
                putInt("ignored", stats.optInt("ignored", 0))
                putInt("duplicate", stats.optInt("duplicate", 0))
                putInt("review", stats.optInt("review", 0))
                putDouble("lastReceivedTimestamp", stats.optLong("lastReceivedTimestamp", 0L).toDouble())
            }

            promise.resolve(result)
        } catch (e: Exception) {
            promise.reject("ERR_HEALTH_STATUS", e.message, e)
        }
    }

    @ReactMethod
    fun setAutomaticDetectionEnabled(enabled: Boolean, promise: Promise) {
        try {
            val prefs = reactContext.getSharedPreferences(
                SmsBroadcastReceiver.PREFS_NAME,
                Context.MODE_PRIVATE
            )
            prefs.edit().putBoolean(SmsBroadcastReceiver.KEY_AUTO_PROCESS, enabled).apply()
            promise.resolve(enabled)
        } catch (e: Exception) {
            promise.reject("ERR_SET_SETTING", e.message, e)
        }
    }

    @ReactMethod
    fun getAutomaticDetectionEnabled(promise: Promise) {
        try {
            val prefs = reactContext.getSharedPreferences(
                SmsBroadcastReceiver.PREFS_NAME,
                Context.MODE_PRIVATE
            )
            val enabled = prefs.getBoolean(SmsBroadcastReceiver.KEY_AUTO_PROCESS, true)
            promise.resolve(enabled)
        } catch (e: Exception) {
            promise.reject("ERR_GET_SETTING", e.message, e)
        }
    }

    @ReactMethod
    fun checkPermissions(promise: Promise) {
        try {
            val receive = ContextCompat.checkSelfPermission(
                reactContext,
                Manifest.permission.RECEIVE_SMS
            ) == PackageManager.PERMISSION_GRANTED

            val read = ContextCompat.checkSelfPermission(
                reactContext,
                Manifest.permission.READ_SMS
            ) == PackageManager.PERMISSION_GRANTED

            val map = Arguments.createMap().apply {
                putBoolean("receiveSms", receive)
                putBoolean("readSms", read)
                putBoolean("granted", receive && read)
            }
            promise.resolve(map)
        } catch (e: Exception) {
            promise.reject("ERR_CHECK_PERMS", e.message, e)
        }
    }

    @ReactMethod
    fun openAppSettings(promise: Promise) {
        try {
            val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                data = Uri.fromParts("package", reactContext.packageName, null)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            reactContext.startActivity(intent)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("ERR_OPEN_SETTINGS", e.message, e)
        }
    }

    @ReactMethod
    fun addListener(eventName: String) {
        // Required for RN NativeEventEmitter
    }

    @ReactMethod
    fun removeListeners(count: Int) {
        // Required for RN NativeEventEmitter
    }
}
