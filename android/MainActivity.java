package com.vibely.pilot;
import android.app.Activity;
import android.os.Bundle;
import android.webkit.*;
import android.view.WindowManager;
public final class MainActivity extends Activity {
 private WebView browser;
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
   public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest r){return !HOME.equals(r.getUrl().toString());}
  });
  setContentView(browser);
  browser.loadUrl(HOME);
 }
 public void onBackPressed(){browser.evaluateJavascript("document.querySelector('#back') ? (document.querySelector('#back').click(),true) : false",value->{if(!"true".equals(value))moveTaskToBack(true);});}
 protected void onDestroy(){browser.destroy();super.onDestroy();}
}
