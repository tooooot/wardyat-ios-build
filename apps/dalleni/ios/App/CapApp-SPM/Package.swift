// swift-tools-version: 5.9
import PackageDescription

// DO NOT MODIFY THIS FILE - managed by Capacitor CLI commands
let package = Package(
    name: "CapApp-SPM",
    platforms: [.iOS(.v15)],
    products: [
        .library(
            name: "CapApp-SPM",
            targets: ["CapApp-SPM"])
    ],
    dependencies: [
        .package(url: "https://github.com/ionic-team/capacitor-swift-pm.git", exact: "8.5.2"),
        .package(name: "CapacitorPushNotifications", path: "../vendor/push-notifications"),
        .package(name: "CapacitorApp", path: "../vendor/app"),
        .package(name: "ContactPicker", path: "../vendor/contact-picker"),
        .package(name: "AppleSignIn", path: "../vendor/apple-signin"),
        .package(name: "WebAuth", path: "../vendor/web-auth")
    ],
    targets: [
        .target(
            name: "CapApp-SPM",
            dependencies: [
                .product(name: "Capacitor", package: "capacitor-swift-pm"),
                .product(name: "Cordova", package: "capacitor-swift-pm"),
                .product(name: "CapacitorPushNotifications", package: "CapacitorPushNotifications"),
                .product(name: "CapacitorApp", package: "CapacitorApp"),
                .product(name: "ContactPicker", package: "ContactPicker"),
                .product(name: "AppleSignIn", package: "AppleSignIn"),
                .product(name: "WebAuth", package: "WebAuth")
            ]
        )
    ]
)
