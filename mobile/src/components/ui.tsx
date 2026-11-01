/**
 * Shared building blocks for the mobile app (D-023, D-032): the same
 * design rules as the website (tokens, 44 pt touch targets, labels on
 * every field, errors next to the field, status shown with words).
 */
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { type ComponentProps, type ReactNode, useEffect, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  type EasingFunction,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { formatNPR, RATE_LABEL } from "@/lib/format";
import { fonts, radius, space, type, usePalette } from "@/lib/theme";
import type { RateType } from "@/lib/types";

export type IconName = ComponentProps<typeof Feather>["name"];

/* ---------- Loading animations (D-054) ---------- */

/** True when the person asked their phone for less motion. */
function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then(setReduce)
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduce);
    return () => sub.remove();
  }, []);
  return reduce;
}

const SMOOTH = Easing.inOut(Easing.ease);

/**
 * A value that runs 0 -> 1 over `duration` and repeats while the component
 * is on screen. Stays at 0 when motion is reduced. `easing` must be a
 * module-level constant, or the loop would restart on every render.
 */
function useLoop(duration: number, easing: EasingFunction = Easing.linear) {
  // One Animated.Value for the life of the component.
  const [value] = useState(() => new Animated.Value(0));
  const reduce = useReduceMotion();
  useEffect(() => {
    if (reduce) {
      value.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(value, { toValue: 1, duration, easing, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [reduce, value, duration, easing]);
  return value;
}

/** The PhotoSathi loader: a camera that bobs and fires a small flash. */
export function CameraLoader() {
  const c = usePalette();
  const t = useLoop(1600, SMOOTH);
  const bob = t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -3, 0] });
  const flash = { inputRange: [0, 0.62, 0.72, 1] };
  return (
    <Animated.View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={{ transform: [{ translateY: bob }] }}
    >
      <Feather name="camera" size={32} color={c.brandText} />
      <Animated.View
        style={{
          position: "absolute",
          right: -4,
          top: -4,
          width: 10,
          height: 10,
          borderRadius: 5,
          backgroundColor: c.brand,
          opacity: t.interpolate({ ...flash, outputRange: [0, 0, 1, 0] }),
          transform: [{ scale: t.interpolate({ ...flash, outputRange: [0.4, 0.4, 1.6, 0.4] }) }],
        }}
      />
    </Animated.View>
  );
}

/** Button spinner: a lens aperture turning. */
function LensSpinner({ color }: { color: string }) {
  const t = useLoop(1200);
  const rotate = t.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
  return (
    <Animated.View style={{ transform: [{ rotate }] }}>
      <Feather name="aperture" size={18} color={color} />
    </Animated.View>
  );
}

/** A softly pulsing placeholder where content is on its way. */
export function Skeleton({ style }: { style?: ViewStyle }) {
  const c = usePalette();
  const t = useLoop(1400, SMOOTH);
  const opacity = t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.45, 1] });
  return (
    <Animated.View
      importantForAccessibility="no-hide-descendants"
      style={[{ backgroundColor: c.line, borderRadius: radius.sm }, style, { opacity }]}
    />
  );
}

/** A scrollable screen with page background and padding. */
export function Screen({
  children,
  scroll = true,
  padded = true,
  onRefresh,
  refreshing = false,
}: {
  children: ReactNode;
  scroll?: boolean;
  padded?: boolean;
  /** D-064: pull down to reload the screen's data. */
  onRefresh?: () => void;
  refreshing?: boolean;
}) {
  const c = usePalette();
  const inner = { padding: padded ? space.lg : 0, gap: space.lg };
  return (
    <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: c.page }}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={inner}
          keyboardShouldPersistTaps="handled"
          refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} /> : undefined}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, inner]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

/** Text in one of the type-scale styles and token colours. */
export function T({
  children,
  variant = "body",
  tone = "ink",
  bold,
  style,
  numberOfLines,
}: {
  children: ReactNode;
  variant?: keyof typeof type;
  tone?: "ink" | "muted" | "brand" | "danger" | "success" | "warning" | "onBrand";
  bold?: boolean;
  style?: object;
  numberOfLines?: number;
}) {
  const c = usePalette();
  const colour = {
    ink: c.ink,
    muted: c.muted,
    brand: c.brandText,
    danger: c.dangerText,
    success: c.successText,
    warning: c.warningText,
    onBrand: c.onBrand,
  }[tone];
  return (
    <Text
      numberOfLines={numberOfLines}
      style={[type[variant], { color: colour }, bold && { fontFamily: fonts.semibold }, style]}
    >
      {children}
    </Text>
  );
}

/** A button. Variants match the website; `loading` blocks repeat taps. */
export function Button({
  title,
  onPress,
  variant = "primary",
  icon,
  loading,
  disabled,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "ghost" | "danger" | "dark";
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
}) {
  const c = usePalette();
  const look = {
    primary: { bg: c.brand, fg: c.onBrand, border: c.brand },
    secondary: { bg: c.line, fg: c.ink, border: c.line },
    ghost: { bg: "transparent", fg: c.ink, border: "transparent" },
    danger: { bg: c.surface, fg: c.dangerText, border: c.dangerText },
    dark: { bg: c.ink, fg: c.page, border: c.ink },
  }[variant];
  const off = disabled || loading;
  /** D-064: a light tap on main and destructive actions, like native apps. */
  function press() {
    if (variant === "primary" || variant === "danger") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
    onPress();
  }
  return (
    <Pressable
      onPress={press}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: look.bg, borderColor: look.border, opacity: off ? 0.55 : pressed ? 0.8 : 1 },
        style,
      ]}
    >
      {loading ? (
        <LensSpinner color={look.fg} />
      ) : (
        icon && <Feather name={icon} size={18} color={look.fg} />
      )}
      <Text style={[type.body, { color: look.fg, fontFamily: fonts.bold }]}>{title}</Text>
    </Pressable>
  );
}

/** A labelled input with hint and error under it. */
export function Field({
  label,
  hint,
  error,
  ...input
}: TextInputProps & { label: string; hint?: string; error?: string | null }) {
  const c = usePalette();
  return (
    <View style={{ gap: space.xs }}>
      <T variant="small" bold>
        {label}
      </T>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={c.muted}
        // Never unlimited (D-050); screens pass tighter limits where the API
        // allows less. The API checks every limit again.
        maxLength={input.multiline ? 2000 : 200}
        style={[
          styles.input,
          type.body,
          {
            color: c.ink,
            backgroundColor: c.surface,
            borderColor: error ? c.dangerText : c.lineStrong,
            minHeight: input.multiline ? 96 : 48,
            textAlignVertical: input.multiline ? "top" : "center",
          },
        ]}
        {...input}
      />
      {error ? (
        <T variant="small" tone="danger">
          {error}
        </T>
      ) : hint ? (
        <T variant="small" tone="muted">
          {hint}
        </T>
      ) : null}
    </View>
  );
}

/** A row of choice chips (single choice), e.g. role or filter. */
export function Chips<V extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: V; label: string }[];
  value: V;
  onChange: (value: V) => void;
}) {
  const c = usePalette();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
      {options.map((option) => {
        const on = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              onChange(option.value);
            }}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            style={[
              styles.chip,
              { borderColor: on ? c.brand : c.line, backgroundColor: on ? c.brandSoft : c.surface },
            ]}
          >
            <T variant="small" tone={on ? "brand" : "ink"} bold>
              {option.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A bordered surface for one group of content. */
export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const c = usePalette();
  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.line }, style]}>
      {children}
    </View>
  );
}

type Tone = "neutral" | "brand" | "success" | "warning" | "danger" | "info";

/** A small label; colour always comes with words. */
export function Badge({ label, tone = "neutral", icon }: { label: string; tone?: Tone; icon?: IconName }) {
  const c = usePalette();
  const look = {
    neutral: [c.sunken, c.ink],
    brand: [c.brandSoft, c.brandText],
    success: [c.successBg, c.successText],
    warning: [c.warningBg, c.warningText],
    danger: [c.dangerBg, c.dangerText],
    info: [c.infoBg, c.infoText],
  }[tone];
  return (
    <View style={[styles.badge, { backgroundColor: look[0] }]}>
      {icon && <Feather name={icon} size={13} color={look[1]} />}
      <Text style={[type.caption, { color: look[1], fontFamily: fonts.semibold }]}>{label}</Text>
    </View>
  );
}

/** Inline message box. */
export function Alert({ tone, children }: { tone: "danger" | "success" | "warning" | "info"; children: ReactNode }) {
  const c = usePalette();
  const look = {
    danger: [c.dangerBg, c.dangerText, "x-circle"],
    success: [c.successBg, c.successText, "check-circle"],
    warning: [c.warningBg, c.warningText, "alert-triangle"],
    info: [c.infoBg, c.infoText, "info"],
  }[tone] as [string, string, IconName];
  return (
    <View
      accessibilityRole="alert"
      style={[styles.alert, { backgroundColor: look[0] }]}
    >
      <Feather name={look[2]} size={16} color={look[1]} style={{ marginTop: 2 }} />
      <Text style={[type.small, { color: look[1], flex: 1 }]}>{children}</Text>
    </View>
  );
}

/** Error message, or nothing. */
export function ErrorText({ message }: { message?: string | null }) {
  return message ? <Alert tone="danger">{message}</Alert> : null;
}

/** Empty state with a next step. */
export function Empty({ icon, title, text, action }: { icon: IconName; title: string; text?: string; action?: ReactNode }) {
  const c = usePalette();
  return (
    <View style={[styles.empty, { borderColor: c.lineStrong }]}>
      <Feather name={icon} size={28} color={c.muted} />
      <T variant="h3" style={{ textAlign: "center" }}>
        {title}
      </T>
      {text && (
        <T tone="muted" style={{ textAlign: "center" }}>
          {text}
        </T>
      )}
      {action}
    </View>
  );
}

/** Spinner with a label. */
export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      style={{ alignItems: "center", padding: space.xxl, gap: space.md }}
    >
      <CameraLoader />
      <T tone="muted">{label}</T>
    </View>
  );
}

/** Rating with its review count, or "No reviews yet". */
export function Rating({ rating, count }: { rating: number | null; count: number }) {
  const c = usePalette();
  if (rating === null || count === 0) return <T variant="small" tone="muted">No reviews yet</T>;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }} accessibilityLabel={`${rating} out of 5 from ${count} reviews`}>
      <Feather name="star" size={14} color={c.accent} />
      <T variant="small" bold>
        {rating.toFixed(1)}
      </T>
      <T variant="small" tone="muted">
        ({count})
      </T>
    </View>
  );
}

/** A price with its basis, e.g. "NPR 85,000 per day". */
export function Price({ amount, rate, prefix }: { amount: number | null; rate?: RateType; prefix?: string }) {
  if (amount === null) return <T variant="small" tone="muted">Price on request</T>;
  return (
    <T variant="small">
      {prefix ? `${prefix} ` : ""}
      <T variant="body" bold>
        {formatNPR(amount)}
      </T>
      {rate ? ` ${RATE_LABEL[rate]}` : ""}
    </T>
  );
}

/** A section heading with optional right-side action. */
export function SectionTitle({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm }}>
      <T variant="h2" style={{ flexShrink: 1 }}>
        {title}
      </T>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
  },
  input: { borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: space.md, paddingVertical: space.sm },
  chip: { minHeight: 40, paddingHorizontal: space.md, borderRadius: 999, borderWidth: 1, justifyContent: "center" },
  card: { borderWidth: 1, borderRadius: radius.md, padding: space.lg, gap: space.sm },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    alignSelf: "flex-start",
  },
  alert: { flexDirection: "row", gap: space.sm, padding: space.md, borderRadius: radius.sm },
  empty: { borderWidth: 1, borderStyle: "dashed", borderRadius: radius.md, padding: space.xl, alignItems: "center", gap: space.sm },
});
