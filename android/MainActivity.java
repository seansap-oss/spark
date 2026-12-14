package com.vibely.pilot;
import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.content.pm.PackageManager;
import android.Manifest;
import android.os.Bundle;
import android.webkit.*;
import android.view.WindowManager;
public final class MainActivity extends Activity {
 private WebView browser;
 private ValueCallback<Uri[]> files;
 private PermissionRequest audio;
 private void answer(boolean allowed){
  if(audio==null)return;
  if(allowed&&HOME.equals(browser.getUrl()))audio.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
  else audio.deny();
  audio=null;
 }
 public void onRequestPermissionsResult(int code,String[] permissions,int[] grants){
  super.onRequestPermissionsResult(code,permissions,grants);
  if(code==44)answer(grants.length>0&&grants[0]==PackageManager.PERMISSION_GRANTED);
 }
 protected void onActivityResult(int code,int result,Intent data){
  super.onActivityResult(code,result,data);
  if(code==43&&files!=null){
   Uri uri=result==RESULT_OK&&data!=null?data.getData():null;
   files.onReceiveValue(uri!=null&&"content".equals(uri.getScheme())?new Uri[]{uri}:null);
   files=null;
  }
 }
 private static final String HOME="https://spark-plum-beta.vercel.app/pilot.html";
 public void onCreate(Bundle state){
  super.onCreate(state);
  getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
  browser=new WebView(this);
  WebSettings settings=browser.getSettings();
  settings.setJavaScriptEnabled(true);
  settings.setDomStorageEnabled(true);
  settings.setAllowFileAccess(false);
  settings.setAllowContentAccess(false);
  settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
  settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
  browser.setWebViewClient(new WebViewClient(){
   public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest r){if(r.isForMainFrame()&&"https://spark-plum-beta.vercel.app/#profile".equals(r.getUrl().toString())){
     try{startActivity(new Intent(Intent.ACTION_VIEW,r.getUrl()));}catch(android.content.ActivityNotFoundException ignored){}
     return true;
    }
    return !HOME.equals(r.getUrl().toString());}
  });
  browser.setWebChromeClient(new WebChromeClient(){
   public boolean onShowFileChooser(WebView view,ValueCallback<Uri[]> cb,FileChooserParams params){
    if(!HOME.equals(view.getUrl()))return false;
    if(files!=null)files.onReceiveValue(null);
    files=cb;
    Intent pick=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
    pick.putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"image/*","video/*","audio/*"});
    try{startActivityForResult(pick,43);}catch(Exception ignored){files=null;cb.onReceiveValue(null);}
    return true;
   }
   public void onPermissionRequest(PermissionRequest r){
    if(!"https://spark-plum-beta.vercel.app/".equals(r.getOrigin().toString())||audio!=null||
       r.getResources().length!=1||!PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r.getResources()[0])){r.deny();return;}
    audio=r;
    if(checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED)answer(true);
    else requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},44);
   }
   public void onPermissionRequestCanceled(PermissionRequest r){if(audio==r)audio=null;}
  });
  setContentView(browser);
  browser.loadUrl(HOME);
 }
 public void onBackPressed(){browser.evaluateJavascript("(()=>{let d=document.querySelector('dialog[open]');if(d){d.close();return true}let b=document.querySelector('.live-chat-room [data-view=chats]')||document.querySelector('#viewRoot [data-view=profile]');if(b){b.click();return true}return false})()",value->{if(!"true".equals(value))moveTaskToBack(true);});}
 protected void onDestroy(){browser.destroy();super.onDestroy();}
}
