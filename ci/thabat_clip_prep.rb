#!/usr/bin/env ruby
# يُشغَّل على macOS بعد `npx cap add ios` و`cap sync` داخل apps/thabat-app: يضيف هدف App Clip (ThabatClip) ويضمّنه في التطبيق.
require 'xcodeproj'
require 'fileutils'

root = ARGV[0] || '.'
proj = Xcodeproj::Project.open(File.join(root, 'ios/App/App.xcodeproj'))
app = proj.targets.find { |t| t.name == 'App' } or abort('لا يوجد هدف App')
dir = File.join(root, 'ios/App/ThabatClip')
FileUtils.mkdir_p(dir)
FileUtils.cp(Dir[File.join(__dir__, 'thabat_clip', '*')], dir)
assets = File.join(dir, 'Assets.xcassets'); FileUtils.mkdir_p(assets)
File.write(File.join(assets, 'Contents.json'), '{"info":{"author":"xcode","version":1}}')
FileUtils.cp_r(File.join(root, 'ios/App/App/Assets.xcassets/AppIcon.appiconset'), assets)

clip = proj.new_target(:application, 'ThabatClip', :ios, '15.0')
clip.product_type = 'com.apple.product-type.application.on-demand-install-capable'
group = proj.main_group.new_group('ThabatClip', 'ThabatClip')
swift = group.new_file('ClipApp.swift')
group.new_file('Info.plist'); group.new_file('ThabatClip.entitlements')
icons = group.new_file('Assets.xcassets')
clip.add_file_references([swift])
clip.resources_build_phase.add_file_reference(icons)
clip.build_configurations.each do |c|
  s = c.build_settings
  s['PRODUCT_BUNDLE_IDENTIFIER'] = 'net.wardyat.thabat.Clip'
  s['PRODUCT_NAME'] = '$(TARGET_NAME)'
  s['INFOPLIST_FILE'] = 'ThabatClip/Info.plist'
  s['CODE_SIGN_ENTITLEMENTS'] = 'ThabatClip/ThabatClip.entitlements'
  s['ASSETCATALOG_COMPILER_APPICON_NAME'] = 'AppIcon'
  s['SWIFT_VERSION'] = '5.0'
  s['TARGETED_DEVICE_FAMILY'] = '1,2'
  s['IPHONEOS_DEPLOYMENT_TARGET'] = '15.0'
  s['GENERATE_INFOPLIST_FILE'] = 'NO'
  s['CODE_SIGN_STYLE'] = 'Automatic'
  s['MARKETING_VERSION'] = '1.0.0'
  s['CURRENT_PROJECT_VERSION'] = '1'
  s['LD_RUNPATH_SEARCH_PATHS'] = '$(inherited) @executable_path/Frameworks'
end
embed = app.new_copy_files_build_phase('Embed App Clips')
embed.dst_subfolder_spec = '16'
embed.dst_path = '$(CONTENTS_FOLDER_PATH)/AppClips'
bf = embed.add_file_reference(clip.product_reference)
bf.settings = { 'ATTRIBUTES' => ['RemoveHeadersOnCopy'] }
app.add_dependency(clip)
proj.save
puts "App Clip target added: #{clip.name} (#{clip.product_type})"
