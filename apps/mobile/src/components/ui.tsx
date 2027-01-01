import {ActivityIndicator,Pressable,StyleSheet,Text,View} from 'react-native';
import {colors,fonts,radius} from '../theme/tokens';
export function ScreenTitle({title,sub}:{title:string;sub?:string}){return(<View><Text style={s.h}>{title}</Text>{sub?<Text style={s.sub}>{sub}</Text>:null}</View>)}
export function PrimaryButton({label,onPress}:{label:string;onPress?:()=>void}){return(<Pressable accessibilityRole='button' onPress={onPress} style={({pressed})=>[s.btn,pressed&&{backgroundColor:colors.primaryHover}]}><Text style={s.btnText}>{label}</Text></Pressable>)}
export function GhostButton({label,onPress}:{label:string;onPress?:()=>void}){return(<Pressable accessibilityRole='button' onPress={onPress} style={s.ghost}><Text style={s.ghostText}>{label}</Text></Pressable>)}
export function StateView({kind,title,body,action,onAction}:{kind:'loading'|'empty'|'offline'|'error';title:string;body:string;action?:string;onAction?:()=>void}){
 return(<View style={s.state}>{kind==='loading'?<ActivityIndicator color={colors.accent} size='large'/>:null}<Text style={s.stateTitle}>{title}</Text><Text style={s.sub}>{body}</Text>{action?<PrimaryButton label={action} onPress={onAction}/>:null}</View>)}
export function Card({children}:{children:React.ReactNode}){return(<View style={s.card}>{children}</View>)}
const s=StyleSheet.create({
 h:{color:colors.text,fontFamily:fonts.heading,fontSize:30,lineHeight:36},
 sub:{color:colors.secondary,fontFamily:fonts.body,fontSize:15,lineHeight:22,marginTop:6},
 btn:{backgroundColor:colors.primary,minHeight:50,borderRadius:radius.button,alignItems:'center',justifyContent:'center',paddingHorizontal:20,marginTop:16},
 btnText:{color:'#fff',fontFamily:fonts.bodySemi,fontSize:16},
 ghost:{minHeight:48,borderRadius:radius.button,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:colors.border,paddingHorizontal:20,marginTop:12},
 ghostText:{color:colors.text,fontFamily:fonts.bodyMedium,fontSize:15},
 state:{flex:1,alignItems:'center',justifyContent:'center',padding:24,gap:8},
 stateTitle:{color:colors.text,fontFamily:fonts.heading,fontSize:22,textAlign:'center',marginTop:12},
 card:{backgroundColor:colors.surface,borderColor:colors.border,borderWidth:1,borderRadius:radius.card,padding:16},
});
