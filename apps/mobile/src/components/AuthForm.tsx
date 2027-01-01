import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { PrimaryButton, ScreenTitle } from './ui';
import { colors, fonts, radius } from '../theme/tokens';

export function Field({ label, value, onChangeText, secure, keyboardType, autoComplete, error }: {
  label: string; value: string; onChangeText: (t: string) => void; secure?: boolean;
  keyboardType?: 'email-address' | 'default'; autoComplete?: string; error?: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <>
      <Text style={s.label}>{label}</Text>
      <TextInput value={value} onChangeText={onChangeText} secureTextEntry={secure && !show}
        autoCapitalize="none" autoCorrect={false} keyboardType={keyboardType ?? 'default'}
        autoComplete={autoComplete as never} placeholderTextColor={colors.secondary}
        placeholder={label} style={s.input} />
      {secure ? (
        <Pressable accessibilityRole="button" onPress={() => setShow(!show)} style={s.reveal}>
          <Text style={s.revealText}>{show ? 'Hide password' : 'Show password'}</Text>
        </Pressable>) : null}
      {error ? <Text style={s.err}>{error}</Text> : null}
    </>
  );
}
export function AuthShell({ title, sub, children, actionLabel, onAction, busy, footer }: {
  title: string; sub: string; children: ReactNode; actionLabel: string;
  onAction: () => void; busy?: boolean; footer?: ReactNode;
}) {
  return (
    <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <ScreenTitle title={title} sub={sub} />
        {children}
        <PrimaryButton label={busy ? 'Please wait…' : actionLabel} onPress={busy ? undefined : onAction} />
        {footer}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
export function LinkText({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={s.link}>
      <Text style={s.linkText}>{label}</Text>
    </Pressable>
  );
}
const s = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background }, content: { padding: 20 },
  label: { color: colors.text, fontFamily: fonts.bodyMedium, marginTop: 18, marginBottom: 8 },
  input: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.button,
    color: colors.text, minHeight: 52, paddingHorizontal: 14, fontFamily: fonts.body },
  reveal: { minHeight: 44, justifyContent: 'center' },
  revealText: { color: colors.accent, fontFamily: fonts.bodyMedium },
  err: { color: colors.error, marginTop: 8, fontFamily: fonts.body },
  link: { minHeight: 48, justifyContent: 'center', alignItems: 'center', marginTop: 8 },
  linkText: { color: colors.accent, fontFamily: fonts.bodySemi },
});
