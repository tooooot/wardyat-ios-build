#!/usr/bin/env python3
"""يحقن ملف wav (16kHz mono s16) في الميكروفون الافتراضي للمحاكي عبر gRPC injectAudio (ترميز protobuf يدوي).
الاستعمال: inject.py file.wav [mode]   (mode: 0 غير محدّد، 1 زمن حقيقي)"""
import sys, time, wave, grpc

def varint(n):
    out = bytearray()
    while True:
        b = n & 0x7F; n >>= 7
        if n: out.append(b | 0x80)
        else: out.append(b); return bytes(out)
def fld_v(num, val): return varint(num << 3) + varint(val)
def fld_b(num, data): return varint(num << 3 | 2) + varint(len(data)) + data

w = wave.open(sys.argv[1], 'rb'); rate = w.getframerate(); assert w.getnchannels() == 1 and w.getsampwidth() == 2
mode = int(sys.argv[2]) if len(sys.argv) > 2 else 0
fmt = fld_v(1, rate) + fld_v(2, 0) + fld_v(3, 1) + (fld_v(4, mode) if mode else b'')
CH = rate // 10   # 100ms
def gen():
    t0 = time.time(); first = True; ts = 0
    while True:
        fr = w.readframes(CH)
        if not fr: break
        pkt = (fld_b(1, fmt) if first else b'') + fld_v(2, ts) + fld_b(3, fr)
        first = False; yield pkt
        ts += 100000
        d = t0 + ts / 1e6 - time.time()
        if d > 0: time.sleep(d)
ch = grpc.insecure_channel('localhost:8554')
call = ch.stream_unary('/android.emulation.control.EmulatorController/injectAudio', request_serializer=lambda b: b, response_deserializer=lambda b: b)
print('inject start', time.strftime('%X'), flush=True)
print('result', call(gen(), timeout=400), 'end', time.strftime('%X'), flush=True)
