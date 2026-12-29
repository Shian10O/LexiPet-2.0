using System;
using System.IO;
using System.Security.Cryptography;
using System.Text;

// Windows CurrentUser DPAPI; local standard OS facility. No argument carries
// credentials, no network, and errors never include input or key details.
internal static class CommunityDpapi
{
    static int Main(string[] args)
    {
        if (args.Length != 1 || (args[0] != "seal" && args[0] != "open")) return 2;
        byte[] input = null, decoded = null, output = null, context = Encoding.UTF8.GetBytes("LexiPet.Community.Provider.v1");
        try
        {
            using (var stream = Console.OpenStandardInput())
            using (var buffer = new MemoryStream())
            {
                var block = new byte[1024]; int count;
                while ((count = stream.Read(block, 0, block.Length)) > 0)
                {
                    if (buffer.Length + count > 12000) return 3;
                    buffer.Write(block, 0, count);
                }
                Array.Clear(block, 0, block.Length);
                input = buffer.ToArray();
                var backing = buffer.GetBuffer();
                Array.Clear(backing, 0, backing.Length);
            }
            if (input.Length == 0) return 3;
            if (args[0] == "seal")
            {
                output = ProtectedData.Protect(input, context, DataProtectionScope.CurrentUser);
                Console.Write(Convert.ToBase64String(output));
            }
            else
            {
                decoded = Convert.FromBase64String(Encoding.UTF8.GetString(input));
                output = ProtectedData.Unprotect(decoded, context, DataProtectionScope.CurrentUser);
                if (output.Length > 12000) return 3;
                using (var stream = Console.OpenStandardOutput()) stream.Write(output, 0, output.Length);
            }
            return 0;
        }
        catch { return 4; }
        finally
        {
            if(input != null) Array.Clear(input,0,input.Length);
            if(decoded != null) Array.Clear(decoded,0,decoded.Length);
            if(output != null) Array.Clear(output,0,output.Length);
            Array.Clear(context,0,context.Length);
        }
    }
}
