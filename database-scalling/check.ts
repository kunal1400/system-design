import { primary, replica } from "./connections.ts";

try {
  const [[writer]] = await primary.query<import("mysql2").RowDataPacket[]>(
    "SELECT @@server_uuid AS id, @@read_only AS readOnly"
  );
  const [[reader]] = await replica.query<import("mysql2").RowDataPacket[]>(
    "SELECT @@server_uuid AS id"
  );
  const [channels] = await replica.query<import("mysql2").RowDataPacket[]>("SHOW REPLICA STATUS");
  if (writer.readOnly || reader.id === writer.id || !channels.some(channel =>
    channel.Source_UUID === writer.id && channel.Replica_IO_Running === "Yes" &&
    channel.Replica_SQL_Running === "Yes"
  )) {
    throw new Error("Expected a writable primary and a running replica of that primary");
  }
  console.log("Primary is writable and the replica is receiving and applying its changes.");
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await Promise.all([primary.end(), replica.end()]);
}
