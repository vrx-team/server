# IPC Module - Game Mod Communication

This module handles Inter-Process Communication (IPC) with game mods, allowing them to send events and data to the VRX server.

## Protocol

The IPC server uses TCP sockets on port 9002 (configurable via `IPC_PORT`).

### Message Format

All messages are JSON objects terminated with a newline (`\n`):

```json
{
  "type": "event_type",
  "game": "vrchat",
  "data": {
    "key": "value"
  }
}
```

### Message Types

#### Player Events

```json
{
  "type": "player_joined",
  "game": "vrchat",
  "data": {
    "userId": "usr_xxxxx",
    "username": "PlayerName"
  }
}
```

```json
{
  "type": "player_left",
  "game": "vrchat",
  "data": {
    "userId": "usr_xxxxx",
    "username": "PlayerName"
  }
}
```

#### Location Events

```json
{
  "type": "location_change",
  "game": "vrchat",
  "data": {
    "worldId": "wrld_xxxxx",
    "instanceId": "12345",
    "location": "wrld_xxxxx:12345"
  }
}
```

#### Avatar Events

```json
{
  "type": "avatar_change",
  "game": "vrchat",
  "data": {
    "avatarId": "avtr_xxxxx",
    "avatarName": "Avatar Name"
  }
}
```

## Game Mod Integration

### C# Example (Unity)

```csharp
using System;
using System.Net.Sockets;
using System.Text;
using Newtonsoft.Json;

public class VRXClient
{
    private TcpClient client;
    private NetworkStream stream;

    public void Connect()
    {
        client = new TcpClient("127.0.0.1", 9002);
        stream = client.GetStream();
    }

    public void SendEvent(string type, object data)
    {
        var message = new
        {
            type = type,
            game = "vrchat",
            data = data
        };

        string json = JsonConvert.SerializeObject(message) + "\n";
        byte[] bytes = Encoding.UTF8.GetBytes(json);
        stream.Write(bytes, 0, bytes.Length);
    }

    public void Disconnect()
    {
        stream?.Close();
        client?.Close();
    }
}

// Usage
var vrx = new VRXClient();
vrx.Connect();

// Send player joined event
vrx.SendEvent("player_joined", new
{
    userId = "usr_12345",
    username = "TestPlayer"
});

vrx.Disconnect();
```

### Python Example

```python
import socket
import json

class VRXClient:
    def __init__(self, host='127.0.0.1', port=9002):
        self.socket = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        self.socket.connect((host, port))

    def send_event(self, event_type, data):
        message = {
            'type': event_type,
            'game': 'vrchat',
            'data': data
        }
        json_str = json.dumps(message) + '\n'
        self.socket.sendall(json_str.encode('utf-8'))

    def close(self):
        self.socket.close()

# Usage
client = VRXClient()
client.send_event('player_joined', {
    'userId': 'usr_12345',
    'username': 'TestPlayer'
})
client.close()
```

### JavaScript/Node.js Example

```javascript
import net from "net";

class VRXClient {
  constructor(host = "127.0.0.1", port = 9002) {
    this.client = net.createConnection({ host, port });
  }

  sendEvent(type, data) {
    const message = {
      type,
      game: "vrchat",
      data,
    };
    this.client.write(JSON.stringify(message) + "\n");
  }

  close() {
    this.client.end();
  }
}

// Usage
const client = new VRXClient();
client.sendEvent("player_joined", {
  userId: "usr_12345",
  username: "TestPlayer",
});
client.close();
```

## Server-Side Usage

```typescript
import { IPCManager } from "./ipc/ipc-manager.js";

const ipcManager = new IPCManager();
await ipcManager.init();

// Listen for all messages
ipcManager.on("message", (message) => {
  console.log("IPC message:", message);
});

// Listen for specific message types
ipcManager.on("message:player_joined", (message) => {
  console.log("Player joined:", message.data);
});

// Send message to specific client
ipcManager.sendToClient("clientId", {
  type: "notification",
  data: { message: "Hello from server!" },
});

// Broadcast to all clients
ipcManager.broadcast({
  type: "announcement",
  data: { message: "Server announcement" },
});

// Cleanup
await ipcManager.shutdown();
```

## Security Considerations

1. **Local Only**: By default, the IPC server only listens on localhost (127.0.0.1)
2. **Validation**: All incoming messages should be validated before processing
3. **Rate Limiting**: Consider implementing rate limiting for IPC messages
4. **Authentication**: For production, consider adding authentication tokens

## Testing

Use `telnet` or `nc` for quick testing:

```bash
# Connect to IPC server
nc localhost 9002

# Send a test message
{"type":"test","game":"vrchat","data":{"test":"message"}}
```
