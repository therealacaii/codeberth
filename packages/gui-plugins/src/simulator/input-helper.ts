// IDB coordinates are logical screen points, independent of the scale used to encode the video.
export const INPUT_HELPER = `
import asyncio, json, logging, sys
from idb.common.types import DomainSocketAddress, HIDButtonType
from idb.grpc.client import Client

async def run():
    address, raw = sys.argv[1:]
    action = json.loads(raw)
    async with Client.build(DomainSocketAddress(address), logging.getLogger("simulator")) as client:
        kind = action["type"]
        if kind == "launch":
            await client.launch(action["bundle"], foreground_if_running=True)
        elif kind == "install":
            async for _ in client.install(action["path"]):
                pass
        elif kind == "home":
            await client.button(HIDButtonType.HOME)
        elif kind == "screenshot":
            sys.stdout.buffer.write(await client.screenshot())
        else:
            screen = (await client.describe()).screen_dimensions
            if not screen or not screen.width_points or not screen.height_points:
                raise RuntimeError("Missing simulator screen dimensions")
            def point(value):
                return (
                    round(value["x"] * (screen.width_points - 1)),
                    round(value["y"] * (screen.height_points - 1)),
                )
            if kind == "tap":
                await client.tap(*point(action["at"]))
            elif kind == "swipe":
                await client.swipe(point(action["from"]), point(action["to"]), duration=0.25)

asyncio.run(run())
`
