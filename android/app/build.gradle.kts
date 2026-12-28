plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// a interface web da raiz do repositório vai para dentro do APK
val repo = rootDir.parentFile
val webAssets = layout.buildDirectory.dir("web")
val syncWeb = tasks.register<Sync>("syncWeb") {
    from(repo.resolve("index.html"))
    from(repo.resolve("config.js"))
    for (folder in listOf("css", "js", "icons")) from(repo.resolve(folder)) { into(folder) }
    into(webAssets.map { it.dir("www") })
}

android {
    namespace = "com.jhonata.music"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.jhonata.music"
        minSdk = 26
        targetSdk = 35
        versionCode = System.getenv("GITHUB_RUN_NUMBER")?.toInt() ?: 1
        versionName = "1.3.0"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    // chave fixa: sem ela cada build assina diferente e a atualização exige desinstalar
    signingConfigs.getByName("debug") {
        System.getenv("KEYSTORE_FILE")?.let {
            storeFile = file(it)
            storePassword = System.getenv("KEYSTORE_PASSWORD")
            keyAlias = "jhonata"
            keyPassword = System.getenv("KEYSTORE_PASSWORD")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    sourceSets.getByName("main").assets.srcDir(webAssets)
    lint { abortOnError = false }
}

tasks.named("preBuild") { dependsOn(syncWeb) }

dependencies {
    val media3 = "1.5.1"
    implementation("androidx.media3:media3-exoplayer:$media3")
    implementation("androidx.media3:media3-session:$media3")
    implementation("com.google.guava:guava:33.3.1-android")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("androidx.work:work-runtime-ktx:2.10.0")

    testImplementation("junit:junit:4.13.2")
    androidTestImplementation("androidx.test:core:1.6.1")
    androidTestImplementation("androidx.test:runner:1.6.2")
    androidTestImplementation("androidx.test.ext:junit:1.2.1")
}
