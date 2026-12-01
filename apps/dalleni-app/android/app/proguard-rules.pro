# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# If your project uses WebView with JS, uncomment the following
# and specify the fully qualified class name to the JavaScript interface
# class:
#-keepclassmembers class fqcn.of.javascript.interface.for.webview {
#   public *;
#}

# Uncomment this to preserve the line number information for
# debugging stack traces.
#-keepattributes SourceFile,LineNumberTable

# If you keep the line number information, uncomment this to
# hide the original source file name.
#-renamesourcefileattribute SourceFile

# معلم: ما يُستدعى بالاسم من جسر Capacitor أو بالانعكاس، فلا يُحذف ولا يُغيّر اسمه
-keepattributes *Annotation*,SourceFile,LineNumberTable,Signature,InnerClasses,EnclosingMethod
-renamesourcefileattribute SourceFile
-keep class com.getcapacitor.** { *; }
-keep class com.capacitorjs.** { *; }
-keep class net.wardyat.dalleni.** { *; }
-keep public class * extends com.getcapacitor.Plugin { *; }
# دخول Google (Credential Manager يحمّل مزوّده بالانعكاس)
-keep class androidx.credentials.playservices.** { *; }
-keep class com.google.android.libraries.identity.googleid.** { *; }
-keepclassmembers class * { @android.webkit.JavascriptInterface <methods>; }
