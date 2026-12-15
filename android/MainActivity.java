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
  android.widget.FrameLayout safe=new android.widget.FrameLayout(this);
  safe.setBackgroundColor(android.graphics.Color.WHITE);
  safe.addView(browser,new android.widget.FrameLayout.LayoutParams(-1,-1));
  android.view.Window window=getWindow();
  window.setStatusBarColor(android.graphics.Color.WHITE);
  window.setNavigationBarColor(android.graphics.Color.WHITE);
  if(android.os.Build.VERSION.SDK_INT>=30){
   window.setDecorFitsSystemWindows(false);
   safe.setOnApplyWindowInsetsListener((v,insets)->{
    int bars=android.view.WindowInsets.Type.systemBars() | android.view.WindowInsets.Type.displayCutout();
    android.graphics.Insets edges=insets.getInsets(bars | android.view.WindowInsets.Type.ime());
    v.setPadding(edges.left,edges.top,edges.right,edges.bottom);
    return android.view.WindowInsets.CONSUMED;
   });
  }else{
   window.getDecorView().setSystemUiVisibility(android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
  }
  setContentView(safe);
  if(android.os.Build.VERSION.SDK_INT>=30){
   int light=android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS|android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
   window.getInsetsController().setSystemBarsAppearance(light,light);
   safe.requestApplyInsets();
  }
  if(android.os.Build.VERSION.SDK_INT>=33){
   getOnBackInvokedDispatcher().registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,this::handleBack);
  }
  browser.loadUrl(HOME);
 }
 private long lastBack=-3000;
 private android.widget.Toast hint;
 private void handleBack(){
  browser.evaluateJavascript("window.vibelyBack ? window.vibelyBack() : 'fallback'",value->{
   if(isFinishing()||isDestroyed())return;
   if("\"exit\"".equals(value)){moveTaskToBack(true);return;}
   if(!"\"fallback\"".equals(value)&&!"null".equals(value))return;
   long now=android.os.SystemClock.elapsedRealtime();
   if(now-lastBack<2000){if(hint!=null)hint.cancel();moveTaskToBack(true);lastBack=-3000;return;}
   lastBack=now;
   hint=android.widget.Toast.makeText(this,"Press back again to exit",android.widget.Toast.LENGTH_SHORT);
   hint.show();
  });
 }
 @Override public void onBackPressed(){handleBack();}
 protected void onDestroy(){browser.destroy();super.onDestroy();}
}
