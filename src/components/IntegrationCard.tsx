import { useTheme } from "@/src/context/ThemeContext";
import React from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";

export type IntegrationBadgeVariant = "success" | "warning" | "neutral" | "danger";

export interface IntegrationCardProps {
  title: string;
  description: string;
  icon: React.ReactNode;
  badgeText?: string;
  badgeVariant?: IntegrationBadgeVariant;
  enabled?: boolean;
  onToggle?: (nextValue: boolean) => void;
  toggleDisabled?: boolean;
  loading?: boolean;
  children?: React.ReactNode;
}

export function IntegrationCard({
  title,
  description,
  icon,
  badgeText,
  badgeVariant = "neutral",
  enabled = false,
  onToggle,
  toggleDisabled = false,
  loading = false,
  children,
}: IntegrationCardProps) {
  const { colors } = useTheme();

  const getBadgeColors = () => {
    switch (badgeVariant) {
      case "success":
        return { bg: colors.successLight, text: colors.success };
      case "warning":
        return { bg: colors.warningLight, text: colors.warning };
      case "danger":
        return { bg: colors.dangerLight, text: colors.danger };
      default:
        return { bg: colors.cardSecondary, text: colors.textSecondary };
    }
  };

  const badgeColors = getBadgeColors();

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.card,
          borderColor: enabled ? colors.primary : colors.cardBorder,
          borderWidth: enabled ? 1.5 : 1,
        },
      ]}
    >
      <View style={styles.headerRow}>
        <View
          style={[
            styles.iconContainer,
            { backgroundColor: colors.cardSecondary },
          ]}
        >
          {icon}
        </View>

        <View style={styles.titleBlock}>
          <View style={styles.titleRow}>
            <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
            {badgeText ? (
              <View
                style={[styles.badge, { backgroundColor: badgeColors.bg }]}
              >
                <Text style={[styles.badgeText, { color: badgeColors.text }]}>
                  {badgeText}
                </Text>
              </View>
            ) : null}
          </View>
          <Text style={[styles.description, { color: colors.textSecondary }]}>
            {description}
          </Text>
        </View>

        {onToggle ? (
          <View style={styles.toggleContainer}>
            {loading ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <Switch
                value={enabled}
                onValueChange={onToggle}
                disabled={toggleDisabled}
                trackColor={{
                  false: colors.cardSecondary,
                  true: colors.primary,
                }}
                thumbColor="#ffffff"
              />
            )}
          </View>
        ) : null}
      </View>

      {children ? (
        <View
          style={[
            styles.footer,
            { borderTopColor: colors.divider },
          ]}
        >
          {children}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    padding: 16,
    shadowColor: "#000",
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 6,
    elevation: 2,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14,
  },
  titleBlock: {
    flex: 1,
    paddingRight: 8,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 4,
  },
  title: {
    fontSize: 16,
    fontWeight: "bold",
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: "700",
  },
  description: {
    fontSize: 12,
    lineHeight: 16,
  },
  toggleContainer: {
    minWidth: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  footer: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    gap: 10,
  },
});
