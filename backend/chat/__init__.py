"""
Chat app: real-time 1-to-1 messages between a client and a creator
(README §3, MVP item 6; D-019).

Messages are saved through the REST API or a WebSocket. The WebSocket side
uses Django Channels with Redis so every open browser tab gets new
messages instantly.
"""
