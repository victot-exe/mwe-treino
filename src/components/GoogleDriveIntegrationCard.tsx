import {
  IntegrationBadgeVariant,
  IntegrationCard,
} from "@/src/components/IntegrationCard";
import { useAlert } from "@/src/context/AlertContext";
import { useTheme } from "@/src/context/ThemeContext";
import {
  conectarGoogleDrive,
  desconectarGoogleDrive,
  fazerBackupGoogleDrive,
  getGoogleDriveStatus,
  GoogleDriveStatus,
  restaurarBackupGoogleDrive,
  setGoogleDriveAutoBackupEnabled,
} from "@/src/services/googleDriveService";
import { AppDispatch } from "@/src/store";
import { carregarExercicios } from "@/src/store/exercicioSlice";
import { carregarTreinos } from "@/src/store/treinoSlice";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useDispatch } from "react-redux";

function formatarDataBackup(iso: string | null): string {
  if (!iso) return "Nenhum backup salvo ainda";
  try {
    const data = new Date(iso);
    const dia = data.getDate().toString().padStart(2, "0");
    const mes = (data.getMonth() + 1).toString().padStart(2, "0");
    const ano = data.getFullYear();
    const hora = data.getHours().toString().padStart(2, "0");
    const min = data.getMinutes().toString().padStart(2, "0");
    return `${dia}/${mes}/${ano} às ${hora}:${min}`;
  } catch {
    return iso;
  }
}

function formatarTamanho(bytes: number): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function GoogleDriveIntegrationCard() {
  const dispatch = useDispatch<AppDispatch>();
  const { colors, reloadTheme } = useTheme();
  const { showAlert, showConfirm } = useAlert();

  const [status, setStatus] = useState<GoogleDriveStatus>({
    availability: "native_module_missing",
    connected: false,
    email: null,
    autoBackupEnabled: false,
    lastBackupAt: null,
    remoteBackup: null,
  });
  const [carregando, setCarregando] = useState(true);
  const [conectando, setConectando] = useState(false);
  const [fazendoBackup, setFazendoBackup] = useState(false);
  const [restaurando, setRestaurando] = useState(false);
  const [alterandoAuto, setAlterandoAuto] = useState(false);

  const atualizarStatus = useCallback(async (fetchRemote = true) => {
    try {
      const next = await getGoogleDriveStatus(fetchRemote);
      setStatus(next);
    } catch (error) {
      console.warn("Erro ao carregar status do Google Drive:", error);
    } finally {
      setCarregando(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void atualizarStatus(true);
    }, [atualizarStatus])
  );

  const handleConectar = async () => {
    if (conectando) return;
    setConectando(true);
    try {
      const res = await conectarGoogleDrive();
      if (res.cancelled) {
        return;
      }
      if (!res.ok) {
        showAlert(
          "Google Drive",
          res.message || "Não foi possível conectar ao Google Drive.",
          "warning"
        );
        return;
      }

      await atualizarStatus(true);
      showAlert(
        "Conta conectada!",
        `Google Drive conectado como ${res.email}. Seus backups serão salvos em uma pasta privada exclusiva do MWE Treino.`,
        "success"
      );
    } finally {
      setConectando(false);
    }
  };

  const handleDesconectar = () => {
    showConfirm(
      "Desconectar Google Drive",
      "Deseja desconectar sua conta Google? Os backups já enviados continuarão salvos no seu Drive.",
      async () => {
        setConectando(true);
        try {
          await desconectarGoogleDrive();
          await atualizarStatus(false);
        } finally {
          setConectando(false);
        }
      },
      false,
      "Desconectar"
    );
  };

  const handleToggleAutoBackup = async (nextVal: boolean) => {
    if (alterandoAuto) return;
    setAlterandoAuto(true);
    try {
      await setGoogleDriveAutoBackupEnabled(nextVal);
      setStatus((prev) => ({ ...prev, autoBackupEnabled: nextVal }));
    } finally {
      setAlterandoAuto(false);
    }
  };

  const handleFazerBackup = async () => {
    if (fazendoBackup || restaurando) return;
    setFazendoBackup(true);
    try {
      const res = await fazerBackupGoogleDrive();
      if (!res.ok) {
        showAlert(
          "Erro no backup",
          res.message || "Não foi possível enviar o backup para o Google Drive.",
          "error"
        );
        return;
      }

      await atualizarStatus(true);
      showAlert(
        "Backup concluído!",
        "Seus exercícios, treinos, histórico e tema foram salvos com segurança no Google Drive.",
        "success"
      );
    } finally {
      setFazendoBackup(false);
    }
  };

  const handleRestaurarBackup = () => {
    if (fazendoBackup || restaurando) return;

    const dataInfo = status.remoteBackup?.modifiedTime
      ? `\n\nÚltimo backup na nuvem: ${formatarDataBackup(status.remoteBackup.modifiedTime)}`
      : "";

    showConfirm(
      "Restaurar Backup",
      `Esta ação substituirá seus treinos, exercícios e histórico locais pelos dados salvos no Google Drive.${dataInfo}\n\nDeseja continuar?`,
      async () => {
        setRestaurando(true);
        try {
          const res = await restaurarBackupGoogleDrive();
          if (!res.ok || !res.summary) {
            showAlert(
              "Erro na restauração",
              res.message || "Não foi possível restaurar o backup.",
              "error"
            );
            return;
          }

          // Recarrega todo o estado do app (Redux + Tema) imediatamente
          await Promise.all([
            dispatch(carregarExercicios()),
            dispatch(carregarTreinos()),
            reloadTheme(),
          ]);

          showAlert(
            "Backup restaurado!",
            `Dados restaurados com sucesso:\n• ${res.summary.exercicios} exercícios\n• ${res.summary.treinos} treinos\n• ${res.summary.sessoesHistorico} sessões no histórico`,
            "success"
          );
        } finally {
          setRestaurando(false);
        }
      },
      true,
      "Restaurar"
    );
  };

  const getBadgeInfo = (): {
    text: string;
    variant: IntegrationBadgeVariant;
  } => {
    if (carregando) {
      return { text: "Verificando...", variant: "neutral" };
    }
    if (status.availability === "unsupported_platform") {
      return { text: "Apenas mobile", variant: "neutral" };
    }
    if (status.availability === "native_module_missing") {
      return { text: "Requer APK", variant: "neutral" };
    }
    if (status.availability === "missing_client_id") {
      return { text: "Sem Client ID", variant: "warning" };
    }
    if (status.connected) {
      return { text: "Conectado", variant: "success" };
    }
    return { text: "Desconectado", variant: "neutral" };
  };

  const badge = getBadgeInfo();
  const ocupado = conectando || fazendoBackup || restaurando;
  const tamanhoStr = status.remoteBackup?.size
    ? ` (${formatarTamanho(status.remoteBackup.size)})`
    : "";

  return (
    <IntegrationCard
      title="Google Drive"
      description="Salve e restaure um backup completo dos seus treinos, exercícios e histórico em uma pasta privada do seu Google Drive."
      icon={
        <MaterialCommunityIcons
          name="google-drive"
          size={22}
          color={status.connected ? colors.success : colors.primary}
        />
      }
      badgeText={badge.text}
      badgeVariant={badge.variant}
      enabled={status.connected}
    >
      {status.availability === "native_module_missing" ? (
        <Text style={[styles.metaText, { color: colors.textMuted }]}>
          Disponível somente em build nativo Android (APK / Development Build).
        </Text>
      ) : null}

      {status.availability === "missing_client_id" ? (
        <Text style={[styles.metaText, { color: colors.warning }]}>
          Configure EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID no arquivo .env antes de gerar o build.
        </Text>
      ) : null}

      {status.availability === "available" && !status.connected ? (
        <TouchableOpacity
          onPress={handleConectar}
          disabled={ocupado || carregando}
          activeOpacity={0.75}
          style={[
            styles.primaryButton,
            { backgroundColor: colors.primary },
          ]}
        >
          {conectando ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <MaterialCommunityIcons name="google" size={17} color="#fff" />
          )}
          <Text style={styles.primaryButtonText}>
            {conectando ? "Conectando..." : "Conectar conta Google"}
          </Text>
        </TouchableOpacity>
      ) : null}

      {status.connected ? (
        <View style={styles.connectedContainer}>
          <View style={styles.metaRow}>
            <Ionicons
              name="person-circle-outline"
              size={15}
              color={colors.textSecondary}
            />
            <Text
              style={[styles.metaText, { color: colors.text }]}
              numberOfLines={1}
            >
              {status.email}
            </Text>
          </View>

          <View style={styles.metaRow}>
            <Ionicons
              name="cloud-done-outline"
              size={15}
              color={colors.textSecondary}
            />
            <Text style={[styles.metaText, { color: colors.textSecondary }]}>
              Último backup: {formatarDataBackup(status.lastBackupAt)}
              {tamanhoStr}
            </Text>
          </View>

          <View style={styles.actionsRow}>
            <TouchableOpacity
              onPress={handleFazerBackup}
              disabled={ocupado}
              activeOpacity={0.75}
              style={[
                styles.actionButton,
                {
                  backgroundColor: colors.primary,
                  borderColor: colors.primary,
                },
              ]}
            >
              {fazendoBackup ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Ionicons name="cloud-upload-outline" size={16} color="#fff" />
              )}
              <Text style={[styles.actionButtonText, { color: "#fff" }]}>
                {fazendoBackup ? "Salvando..." : "Fazer backup"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleRestaurarBackup}
              disabled={ocupado}
              activeOpacity={0.75}
              style={[
                styles.actionButton,
                {
                  backgroundColor: colors.cardSecondary,
                  borderColor: colors.cardBorder,
                },
              ]}
            >
              {restaurando ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Ionicons
                  name="cloud-download-outline"
                  size={16}
                  color={colors.primary}
                />
              )}
              <Text style={[styles.actionButtonText, { color: colors.text }]}>
                {restaurando ? "Restaurando..." : "Restaurar"}
              </Text>
            </TouchableOpacity>
          </View>

          <View
            style={[
              styles.autoBackupRow,
              {
                backgroundColor: colors.cardSecondary,
                borderColor: colors.cardBorder,
              },
            ]}
          >
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={[styles.autoBackupTitle, { color: colors.text }]}>
                Backup automático após treino
              </Text>
              <Text
                style={[styles.autoBackupDesc, { color: colors.textSecondary }]}
              >
                Envia um novo snapshot silenciosamente ao concluir cada treino.
              </Text>
            </View>
            <Switch
              value={status.autoBackupEnabled}
              onValueChange={handleToggleAutoBackup}
              disabled={alterandoAuto || ocupado}
              trackColor={{
                false: colors.card,
                true: colors.primary,
              }}
              thumbColor="#ffffff"
            />
          </View>

          <TouchableOpacity
            onPress={handleDesconectar}
            disabled={ocupado}
            activeOpacity={0.7}
            style={styles.disconnectButton}
          >
            <Ionicons name="log-out-outline" size={15} color={colors.danger} />
            <Text style={[styles.disconnectText, { color: colors.danger }]}>
              Desconectar conta Google
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </IntegrationCard>
  );
}

const styles = StyleSheet.create({
  connectedContainer: {
    gap: 10,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  metaText: {
    fontSize: 12,
    lineHeight: 17,
    flexShrink: 1,
  },
  primaryButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 10,
  },
  primaryButtonText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "700",
  },
  actionsRow: {
    flexDirection: "row",
    gap: 8,
  },
  actionButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  actionButtonText: {
    fontSize: 13,
    fontWeight: "600",
  },
  autoBackupRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  autoBackupTitle: {
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 2,
  },
  autoBackupDesc: {
    fontSize: 11,
    lineHeight: 15,
  },
  disconnectButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 6,
  },
  disconnectText: {
    fontSize: 12,
    fontWeight: "600",
  },
});
