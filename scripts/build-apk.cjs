'use strict';
const fs=require('fs');const path=require('path');const {spawnSync}=require('child_process');
const root=path.resolve(__dirname,'..');
const env={...process.env,NODE_ENV:'production',CI:'1',EXPO_NO_CACHE:'1'};
if(process.platform==='win32'){
 const candidates=[env.JAVA_HOME,path.join(env.ProgramFiles||'C:/Program Files','Java/jdk-17'),path.join(env.ProgramFiles||'C:/Program Files','Android/Android Studio/jbr')].filter(Boolean);
 env.JAVA_HOME=candidates.find(p=>fs.existsSync(path.join(p,'bin/java.exe')))||env.JAVA_HOME;
 env.ANDROID_HOME=env.ANDROID_HOME||env.ANDROID_SDK_ROOT||(env.LOCALAPPDATA?path.join(env.LOCALAPPDATA,'Android/Sdk'):undefined);
 if(env.ANDROID_HOME)env.ANDROID_SDK_ROOT=env.ANDROID_HOME;
}
function run(command,args,cwd=root){
 const result=spawnSync(command,args,{cwd,env,stdio:'inherit',windowsHide:true});
 if(result.error)throw result.error;
 if(result.status!==0)process.exit(result.status||1);
}
run(process.execPath,['scripts/expo.cjs','prebuild','--platform','android','--no-install']);
if(process.platform==='win32')run('cmd.exe',['/d','/s','/c','gradlew.bat :app:assembleRelease --console=plain --no-daemon --max-workers=2'],path.join(root,'android'));
else run('./gradlew',[':app:assembleRelease','--console=plain','--no-daemon','--max-workers=2'],path.join(root,'android'));
const version=JSON.parse(fs.readFileSync(path.join(root,'app.json'),'utf8')).expo.version;
const output=path.join(root,'dist/apk',`NexusPort-${version}.apk`);fs.mkdirSync(path.dirname(output),{recursive:true});
fs.copyFileSync(path.join(root,'android/app/build/outputs/apk/release/app-release.apk'),output);
console.log('APK: '+output);
