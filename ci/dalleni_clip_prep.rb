#!/usr/bin/env ruby
# يُشغَّل على macOS داخل apps/dalleni: يضيف هدف App Clip (DalleniClip) ويضمّنه في التطبيق.
require 'xcodeproj'
require 'fileutils'

root = ARGV[0] || '.'
proj = Xcodeproj::Project.open(File.join(root, 'ios/App/App.xcodeproj'))
app = proj.targets.find { |t| t.name == 'App' } or abort('لا يوجد هدف App')
dir = File.join(root, 'ios/App/DalleniClip')
FileUtils.mkdir_p(dir)
FileUtils.cp(Dir[File.join(__dir__, 'dalleni_clip', '*')], dir)
assets = File.join(dir, 'Assets.xcassets'); FileUtils.mkdir_p(assets)
File.write(File.join(assets, 'Contents.json'), '{"info":{"author":"xcode","version":1}}')
FileUtils.cp_r(File.join(root, 'ios/App/App/Assets.xcassets/AppIcon.appiconset'), assets)

clip = proj.new_target(:application, 'DalleniClip', :ios, '15.0')
clip.product_type = 'com.apple.product-type.application.on-demand-install-capable'
group = proj.main_group.new_group('DalleniClip', 'DalleniClip')
swift = group.new_file('ClipApp.swift')
group.new_file('Info.plist'); group.new_file('DalleniClip.entitlements')
icons = group.new_file('Assets.xcassets')
clip.add_file_references([swift])
clip.resources_build_phase.add_file_reference(icons)
clip.build_configurations.each do |c|
  s = c.build_settings
  s['PRODUCT_BUNDLE_IDENTIFIER'] = 'net.wardyat.dalleni.Clip'
  s['PRODUCT_NAME'] = '$(TARGET_NAME)'
  s['INFOPLIST_FILE'] = 'DalleniClip/Info.plist'
  s['CODE_SIGN_ENTITLEMENTS'] = 'DalleniClip/DalleniClip.entitlements'
  s['ASSETCATALOG_COMPILER_APPICON_NAME'] = 'AppIcon'
  s['SWIFT_VERSION'] = '5.0'
  s['TARGETED_DEVICE_FAMILY'] = '1'
  s['IPHONEOS_DEPLOYMENT_TARGET'] = '15.0'
  s['OTHER_LDFLAGS'] = '$(inherited)'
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
# التطبيق يعلن الكليب التابع له ونطاقه
ent = File.join(root, 'ios/App/App/App.entitlements')
e = Xcodeproj::Plist.read_from_path(ent)
e['com.apple.developer.associated-appclip-app-identifiers'] = ['$(AppIdentifierPrefix)net.wardyat.dalleni.Clip']
e['com.apple.developer.associated-domains'] |= ['appclips:moallem.wardyat.net']
Xcodeproj::Plist.write_to_path(e, ent)
proj.save
puts "App Clip target added: #{clip.name} (#{clip.product_type})"
