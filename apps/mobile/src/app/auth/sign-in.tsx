import {useState} from 'react';
import {KeyboardAvoidingView,Platform,ScrollView,StyleSheet,Text,TextInput} from 'react-native';
import {router,useLocalSearchParams} from 'expo-router';
import {PrimaryButton,ScreenTitle} from '../../components/ui';
import {colors,fonts,radius} from '../../theme/tokens';
export default function SignIn(){const {next}=useLocalSearchParams<{next?:string}>();
 const [email,setEmail]=useState('');const [password,setPassword]=useState('');const [err,setErr]=useState('');
 const submit=()=>{if(!email.includes('@')){setErr('Enter a valid email address');return;}
  if(!password){setErr('Password is required');return;}
  // Step 3 wires native auth; resume intended destination after sign-in.
  if(next)router.replace(next as never);else router.back();};
 return(<KeyboardAvoidingView style={s.flex} behavior={Platform.OS==='ios'?'padding':'height'}>
 <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps='handled'>
 <ScreenTitle title='Sign in' sub='Continue where you left off.'/>
 <Text style={s.label}>Email</Text>
 <TextInput value={email} onChangeText={setEmail} autoCapitalize='none' keyboardType='email-address' placeholder='you@example.com' placeholderTextColor={colors.secondary} style={s.input}/>
 <Text style={s.label}>Password</Text>
 <TextInput value={password} onChangeText={setPassword} secureTextEntry placeholder='Password' placeholderTextColor={colors.secondary} style={s.input}/>
 {err?<Text style={s.err}>{err}</Text>:null}
 <PrimaryButton label='Sign in and continue' onPress={submit}/>
 </ScrollView></KeyboardAvoidingView>);}
const s=StyleSheet.create({flex:{flex:1,backgroundColor:colors.background},content:{padding:20},
label:{color:colors.text,fontFamily:fonts.bodyMedium,marginTop:18,marginBottom:8},
input:{backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border,borderRadius:radius.button,color:colors.text,minHeight:52,paddingHorizontal:14,fontFamily:fonts.body},
err:{color:colors.error,marginTop:12,fontFamily:fonts.body}});
