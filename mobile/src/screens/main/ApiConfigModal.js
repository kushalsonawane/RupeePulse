import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Alert,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { Colors, Spacing, Radius, FontSize, FontWeight } from "../../constants/theme";
import { getApiSettings, saveApiSettings } from "../../services/localDB";
import { updateApiBaseUrl, resolveBaseUrl, API_PRESETS } from "../../services/api";

const PRESET_OPTIONS = [
  { id: "production", label: "Cloud Production", desc: API_PRESETS.production },
  { id: "emulator", label: "Android Emulator (10.0.2.2)", desc: API_PRESETS.emulator },
  { id: "lan", label: "Local LAN / Wi-Fi", desc: "Connect to your PC's IP on port 5000" },
  { id: "custom", label: "Custom Server URL", desc: "Self-hosted or staging instance" },
];

export default function ApiConfigModal({ visible, onClose }) {
  const [activeEnv, setActiveEnv] = useState("production");
  const [lanIp, setLanIp] = useState("192.168.1.100");
  const [lanPort, setLanPort] = useState("5000");
  const [customUrl, setCustomUrl] = useState("");

  useEffect(() => {
    if (visible) {
      getApiSettings().then((s) => {
        if (s) {
          setActiveEnv(s.active_env || "production");
          setLanIp(s.lan_ip || "192.168.1.100");
          setLanPort(s.lan_port || "5000");
          setCustomUrl(s.custom_url || "");
        }
      });
    }
  }, [visible]);

  const handleSave = async () => {
    const config = {
      active_env: activeEnv,
      lan_ip: lanIp.trim(),
      lan_port: lanPort.trim(),
      custom_url: customUrl.trim(),
    };

    const targetUrl = resolveBaseUrl(config);
    await saveApiSettings(config);
    updateApiBaseUrl(targetUrl);

    Alert.alert("API Endpoint Updated", `Active backend: ${targetUrl}`);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={true} onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />

        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>Backend API Configuration</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Feather name="x" size={18} color={Colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <Text style={styles.desc}>
            Configure whether RupeePulse syncs with cloud production, your local development machine, or an Android emulator.
          </Text>

          {/* Option list */}
          <View style={styles.optionList}>
            {PRESET_OPTIONS.map((opt) => {
              const active = activeEnv === opt.id;
              return (
                <TouchableOpacity
                  key={opt.id}
                  style={[styles.optionItem, active && styles.optionItemActive]}
                  onPress={() => setActiveEnv(opt.id)}
                  activeOpacity={0.8}
                >
                  <View style={[styles.radio, active && styles.radioActive]}>
                    {active && <View style={styles.radioInner} />}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.optionLabel, active && styles.optionLabelActive]}>
                      {opt.label}
                    </Text>
                    <Text style={styles.optionDesc} numberOfLines={1}>
                      {opt.desc}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* LAN Inputs */}
          {activeEnv === "lan" && (
            <View style={styles.customBox}>
              <Text style={styles.inputLabel}>PC / Server Local IP</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. 192.168.1.15"
                placeholderTextColor={Colors.textMuted}
                value={lanIp}
                onChangeText={setLanIp}
              />
              <Text style={styles.inputLabel}>Port</Text>
              <TextInput
                style={styles.input}
                placeholder="5000"
                placeholderTextColor={Colors.textMuted}
                keyboardType="numeric"
                value={lanPort}
                onChangeText={setLanPort}
              />
            </View>
          )}

          {/* Custom URL Input */}
          {activeEnv === "custom" && (
            <View style={styles.customBox}>
              <Text style={styles.inputLabel}>Custom Backend URL</Text>
              <TextInput
                style={styles.input}
                placeholder="https://api.yourdomain.com"
                placeholderTextColor={Colors.textMuted}
                value={customUrl}
                onChangeText={setCustomUrl}
                autoCapitalize="none"
              />
            </View>
          )}

          <TouchableOpacity style={styles.saveBtn} onPress={handleSave} activeOpacity={0.85}>
            <Text style={styles.saveBtnText}>Save API Endpoint</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: Colors.bgOverlay,
  },
  card: {
    backgroundColor: Colors.bgCard,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 20,
    paddingHorizontal: 20,
    paddingBottom: 36,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  title: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },
  closeBtn: {
    padding: 6,
    borderRadius: Radius.full,
    backgroundColor: Colors.bgCardAlt,
  },
  desc: {
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
    marginBottom: 16,
    lineHeight: 18,
  },
  optionList: {
    gap: 8,
    marginBottom: 14,
  },
  optionItem: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.bgCardAlt,
    borderRadius: Radius.lg,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  optionItemActive: {
    borderColor: Colors.green,
    backgroundColor: Colors.greenDim,
  },
  radio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: Colors.borderStrong,
    marginRight: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  radioActive: {
    borderColor: Colors.green,
  },
  radioInner: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.green,
  },
  optionLabel: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
  },
  optionLabelActive: {
    color: Colors.greenDeep,
    fontWeight: FontWeight.bold,
  },
  optionDesc: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 2,
  },
  customBox: {
    backgroundColor: Colors.bgCardAlt,
    borderRadius: Radius.md,
    padding: 12,
    marginBottom: 12,
  },
  inputLabel: {
    fontSize: 10,
    fontWeight: FontWeight.bold,
    color: Colors.textSecondary,
    textTransform: "uppercase",
    marginBottom: 4,
  },
  input: {
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: FontSize.sm,
    color: Colors.textPrimary,
    marginBottom: 8,
  },
  saveBtn: {
    backgroundColor: Colors.green,
    borderRadius: Radius.md,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 8,
  },
  saveBtnText: {
    color: Colors.textInverse,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
  },
});
