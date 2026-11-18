#!/usr/bin/env ruby
# يُشغَّل على macOS بعد `npx cap add ios` داخل apps/thabat-app: يضيف إضافة التفريغ المتصل LiveStt ويسجّلها في الجسر.
require 'xcodeproj'
require 'fileutils'
root = ARGV[0] || '.'
dst = File.join(root, 'ios/App/App')
%w[LiveSttPlugin.swift MainViewController.swift].each { |f| FileUtils.cp(File.join(__dir__, 'ios', f), dst) }
proj = Xcodeproj::Project.open(File.join(root, 'ios/App/App.xcodeproj'))
app = proj.targets.find { |t| t.name == 'App' } or abort('لا يوجد هدف App')
grp = proj.main_group.find_subpath('App', true)
refs = %w[LiveSttPlugin.swift MainViewController.swift].map { |f| grp.files.find { |x| x.path == f } || grp.new_file(f) }
app.add_file_references(refs)
proj.save
sb = File.join(dst, 'Base.lproj/Main.storyboard'); s = File.read(sb)
abort('Main.storyboard: لم يوجد CAPBridgeViewController') unless s.include?('customClass="CAPBridgeViewController"')
s = s.sub('customClass="CAPBridgeViewController" customModule="Capacitor"', 'customClass="MainViewController" customModule="App"')
File.write(sb, s)
puts 'LiveStt مسجّلة: ' + (s.include?('MainViewController') ? 'نعم' : 'لا')
