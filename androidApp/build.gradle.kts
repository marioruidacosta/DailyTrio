import java.util.Properties

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
}

// Supabase settings live in the untracked local.properties (or the environment); CI builds with placeholders.
val localProperties = Properties().apply {
    rootProject.file("local.properties").takeIf { it.exists() }?.inputStream()?.use { load(it) }
}

android {
    namespace = "com.mcosta.dailytrio"
    compileSdk = 37

    defaultConfig {
        applicationId = "com.mcosta.dailytrio"
        minSdk = 26
        targetSdk = 37
        versionCode = 1
        versionName = "0.1"

        fun setting(name: String, placeholder: String) =
            (localProperties.getProperty(name) ?: System.getenv(name))?.trim()?.takeIf { it.isNotEmpty() } ?: placeholder
        fun literal(value: String) = "\"" + value.replace("\\", "\\\\").replace("\"", "\\\"") + "\""
        buildConfigField("String", "SUPABASE_URL", literal(setting("SUPABASE_URL", "https://example.invalid")))
        buildConfigField("String", "SUPABASE_PUBLISHABLE_KEY", literal(setting("SUPABASE_PUBLISHABLE_KEY", "missing")))
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
    androidResources {
        // The model is memory-mapped straight from the APK, so it must be stored uncompressed.
        noCompress += "tflite"
    }
    testOptions {
        unitTests.isIncludeAndroidResources = true
        unitTests.all { test ->
            // Robolectric downloads its Android runtime jars itself; on Windows trust the OS
            // certificate store so TLS-inspecting networks work.
            if (System.getProperty("os.name").startsWith("Windows")) {
                test.systemProperty("javax.net.ssl.trustStoreType", "Windows-ROOT")
            }
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17)
    }
}

// The word lists the app needs offline come straight from data/, never copied into the source tree.
abstract class CopyWordAssets : DefaultTask() {
    @get:InputFiles
    abstract val sources: ConfigurableFileCollection

    @get:OutputDirectory
    abstract val outputDir: DirectoryProperty

    @TaskAction
    fun copy() {
        val out = outputDir.get().asFile
        out.deleteRecursively()
        out.mkdirs()
        sources.files.forEach {
            if (!it.isFile) throw GradleException("Missing word list: ${it.absolutePath}")
            it.copyTo(out.resolve(it.name))
        }
    }
}

val copyWordAssets = tasks.register<CopyWordAssets>("copyWordAssets") {
    sources.from(rootProject.file("data/bridge/words.txt"), rootProject.file("data/common-words.txt"))
}

androidComponents {
    onVariants { variant ->
        variant.sources.assets?.addGeneratedSourceDirectory(copyWordAssets, CopyWordAssets::outputDir)
    }
}

dependencies {
    implementation(project(":shared"))
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.core.splashscreen)
    implementation(libs.androidx.activity.compose)
    implementation(platform(libs.compose.bom))
    implementation(libs.compose.material3)
    implementation(libs.compose.material.icons.core)
    implementation(libs.compose.ui.text.google.fonts)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.navigation.compose)
    implementation(libs.ktor.client.okhttp)
    implementation(libs.coil.compose)
    implementation(libs.coil.network.okhttp)
    implementation(libs.litert)
    debugImplementation(libs.compose.ui.tooling)
    debugImplementation(libs.compose.ui.test.manifest)

    testImplementation(libs.junit)
    testImplementation(libs.robolectric)
    testImplementation(libs.androidx.test.core)
    testImplementation(libs.kotlinx.coroutines.test)
    testImplementation(libs.compose.ui.test.junit4)
}
