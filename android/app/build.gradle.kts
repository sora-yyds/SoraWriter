plugins {
    id("com.android.application")
}

android {
    namespace = "io.sorawriter.android.validation"
    compileSdk = 35

    defaultConfig {
        applicationId = "io.sorawriter.android.validation"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "2.0.0-validation.1"
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro",
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation("androidx.webkit:webkit:1.14.0")
}
